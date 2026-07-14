"""
Query router — Full 6-stage RAG pipeline with SSE streaming.
"""

from __future__ import annotations

import json
import time
from typing import Optional

import structlog
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.services.embedder import embedding_service
from app.services.retriever import hybrid_retriever
from app.services.llm import llm_service, SYSTEM_PROMPT_TEMPLATE

log = structlog.get_logger()

router = APIRouter()

TOP_K_DENSE = 20
TOP_K_FINAL = 8


# ─── Request / Response models ────────────────────────────────

class QueryRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    repo_id: str = Field(..., min_length=1)
    session_id: Optional[str] = None
    stream: bool = True
    model: Optional[str] = None


class QueryResponse(BaseModel):
    answer: str
    sources: list[dict[str, str]]
    tokens_used: int
    latency_ms: int


# ─── SSE helper ───────────────────────────────────────────────

def _sse_event(data: dict) -> str:
    """Format a Server-Sent Event."""
    return f"data: {json.dumps(data)}\n\n"


# ─── POST /query/ ─────────────────────────────────────────────

@router.post("/")
async def query_codebase(req: QueryRequest):
    """
    6-stage RAG pipeline:
    1. Embed question
    2. Dense retrieval (Pinecone)
    3. BM25 keyword search
    4. Reciprocal Rank Fusion
    5. Build context (top 8 chunks)
    6. LLM completion (streaming or sync)
    """
    start_time = time.time()

    log.info("query_start", question=req.question[:100], repo_id=req.repo_id)

    try:
        # Stage 1: Embed the question
        question_embedding = await embedding_service.embed_single(req.question)

        # Stage 2: Dense retrieval from Pinecone
        dense_results = await hybrid_retriever.dense_search(
            embedding=question_embedding,
            repo_id=req.repo_id,
            top_k=TOP_K_DENSE,
        )

        if not dense_results:
            if req.stream:
                return _no_results_stream()
            return QueryResponse(
                answer="No relevant code found for this query. Make sure the repository is indexed.",
                sources=[],
                tokens_used=0,
                latency_ms=int((time.time() - start_time) * 1000),
            )

        # Stage 3: BM25 keyword search on candidates
        bm25_results = hybrid_retriever.bm25_search(req.question, dense_results)

        # Stage 4: Reciprocal Rank Fusion
        fused_results = hybrid_retriever.rrf_fusion(dense_results, bm25_results)

        # Stage 5: Select top K chunks and build context
        top_chunks = fused_results[:TOP_K_FINAL]
        context = hybrid_retriever.build_context_prompt(top_chunks)

        # Build sources list
        sources = [
            {
                "file": chunk.file_path,
                "lines": f"L{chunk.line_start}-L{chunk.line_end}",
                "function": chunk.function_name or "",
                "language": chunk.language,
            }
            for chunk in top_chunks
        ]

        # Detect primary language from chunks
        languages = [c.language for c in top_chunks if c.language]
        primary_lang = max(set(languages), key=languages.count) if languages else "mixed"

        # Stage 6: LLM completion
        if req.stream:
            return _stream_response(context, req.question, primary_lang, sources, start_time, req.model)

        # Non-streaming response
        answer = await llm_service.completion(context, req.question, primary_lang)
        latency_ms = int((time.time() - start_time) * 1000)

        log.info("query_complete", latency_ms=latency_ms)

        return QueryResponse(
            answer=answer,
            sources=sources,
            tokens_used=0,  # TODO: track from OpenAI response
            latency_ms=latency_ms,
        )

    except Exception as e:
        log.error("query_error", error=str(e))
        raise HTTPException(status_code=500, detail=f"Query failed: {str(e)}")


def _stream_response(
    context: str,
    question: str,
    language: str,
    sources: list[dict[str, str]],
    start_time: float,
    model: Optional[str] = None,
) -> StreamingResponse:
    """Create an SSE streaming response."""

    async def event_generator():
        try:
            import tiktoken
            
            try:
                encoding = tiktoken.encoding_for_model(model or llm_service._model)
            except Exception:
                encoding = tiktoken.get_encoding("cl100k_base")
                
            system_prompt = SYSTEM_PROMPT_TEMPLATE.format(language=language, context=context)
            prompt_tokens = len(encoding.encode(system_prompt)) + len(encoding.encode(question))
            
            full_response = ""
            async for chunk in llm_service.stream_completion(context, question, language, model):
                full_response += chunk
                yield _sse_event({"type": "chunk", "content": chunk})
 
            completion_tokens = len(encoding.encode(full_response))
            latency_ms = int((time.time() - start_time) * 1000)
            
            yield _sse_event({"type": "sources", "files": sources})
            yield _sse_event({
                "type": "done",
                "model": llm_service._model,
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "tokens_used": prompt_tokens + completion_tokens,
                "latency_ms": latency_ms,
            })

        except Exception as e:
            log.error("stream_error", error=str(e))
            yield _sse_event({"type": "error", "message": str(e)})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


def _no_results_stream() -> StreamingResponse:
    """Stream a 'no results' response."""

    async def gen():
        yield _sse_event({
            "type": "chunk",
            "content": "No relevant code found. Please make sure the repository is indexed.",
        })
        yield _sse_event({"type": "sources", "files": []})
        yield _sse_event({"type": "done", "tokens_used": 0, "latency_ms": 0})

    return StreamingResponse(gen(), media_type="text/event-stream")

class ReviewRequest(BaseModel):
    diff_content: str = Field(..., min_length=1)
    repo_id: str = Field(..., min_length=1)

@router.post("/review-diff")
async def review_pull_request_diff(req: ReviewRequest):
    """
    Analyzes code diff for bugs, errors, security risks and returns structured comments.
    """
    try:
        system_prompt = (
            "You are a senior codebase reviewer. Analyze the pull request diff provided.\n"
            "For each issue identified, specify the file path, the exact line number (reconstructed from additions in the diff), the severity ('info', 'warning', 'error'), and a helpful review comment.\n"
            "Return ONLY a valid JSON list matching this schema:\n"
            '[{"path": "string", "line": number, "severity": "string", "comment": "string"}]\n'
            "Do NOT wrap it in markdown code blocks like ```json. Do NOT output any other text or prose."
        )
        
        from app.services.llm import llm_service
        
        response = await llm_service._client.chat.completions.create(
            model=llm_service._model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": req.diff_content},
            ],
            temperature=0.1,
            max_tokens=1500,
        )
        
        raw_content = response.choices[0].message.content or "[]"
        
        import re
        m = re.search(r"```json\s*(.*?)\s*```", raw_content, re.DOTALL | re.IGNORECASE)
        if m:
            raw_content = m.group(1).strip()
        else:
            m_generic = re.search(r"```\s*(.*?)\s*```", raw_content, re.DOTALL | re.IGNORECASE)
            if m_generic:
                raw_content = m_generic.group(1).strip()
                
        parsed = json.loads(raw_content.strip())
        return parsed
        
    except Exception as e:
        log.error("diff_review_error", repo_id=req.repo_id, error=str(e))
        raise HTTPException(status_code=500, detail=f"Review failed: {str(e)}")

class CommitsRequest(BaseModel):
    commits: list[str] = Field(..., min_items=1)
    repo_id: str = Field(..., min_length=1)

@router.post("/summarize-commits")
async def summarize_commits(req: CommitsRequest):
    """
    Summarizes recent commit logs between sync events into a semantic, clean update message.
    """
    try:
        system_prompt = (
            "You are a technical writer and release engineer.\n"
            "Summarize the list of developer commit messages provided into a concise, professional 3-4 sentence paragraph.\n"
            "Highlight the most significant features added, bug fixes resolved, or refactorings completed."
        )
        
        commits_text = "\n".join(f"- {c}" for c in req.commits)
        
        from app.services.llm import llm_service
        
        response = await llm_service._client.chat.completions.create(
            model=llm_service._model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": f"Commit logs:\n{commits_text}"},
            ],
            temperature=0.2,
            max_tokens=300,
        )
        
        summary = response.choices[0].message.content or ""
        return {"summary": summary.strip()}
        
    except Exception as e:
        log.error("commits_summarization_error", repo_id=req.repo_id, error=str(e))
        raise HTTPException(status_code=500, detail=f"Summarization failed: {str(e)}")