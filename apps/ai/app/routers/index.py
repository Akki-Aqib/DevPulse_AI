"""
Index router — receives files from the API service and processes them
through the chunking → embedding → vector store pipeline.
"""

from __future__ import annotations

import json
import redis
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
import structlog
from pinecone import Pinecone

from app.core.config import settings
from app.services.chunker import ast_chunker, count_tokens
from app.services.embedder import embedding_service
from app.services.imports_parser import parse_imports

log = structlog.get_logger()

router = APIRouter()

_redis_client = None

def _get_redis_client():
    global _redis_client
    if _redis_client is None:
        _redis_client = redis.from_url(settings.REDIS_URL, decode_responses=True)
    return _redis_client

# ─── Pinecone client ──────────────────────────────────────────

_pc: Pinecone | None = None


def _get_pinecone_index():
    global _pc
    if _pc is None:
        _pc = Pinecone(api_key=settings.PINECONE_API_KEY)
    return _pc.Index(settings.PINECONE_INDEX_NAME)


# ─── Request / Response models ────────────────────────────────

class IndexRequest(BaseModel):
    file_path: str = Field(..., min_length=1)
    content: str = Field(..., min_length=1)
    language: str = Field(default="plaintext")
    repo_id: str = Field(..., min_length=1)
    commit_sha: str = Field(..., min_length=1)


class IndexResponse(BaseModel):
    chunks_processed: int
    tokens_used: int
    cached_hits: int


# ─── POST /index/ ─────────────────────────────────────────────

@router.post("/", response_model=IndexResponse)
async def index_file(req: IndexRequest) -> IndexResponse:
    """
    Index a single file:
    1. AST-aware chunking
    2. Batch embed chunks
    3. Upsert vectors to Pinecone
    """
    log.info(
        "index_file_start",
        file_path=req.file_path,
        language=req.language,
        repo_id=req.repo_id,
    )

    try:
        # Step 1: Chunk the file
        chunks = ast_chunker.chunk(req.content, req.language)

        if not chunks:
            log.info("no_chunks_extracted", file_path=req.file_path)
            return IndexResponse(chunks_processed=0, tokens_used=0, cached_hits=0)

        # Step 2: Prepare texts for embedding (with import context)
        texts = [chunk.with_context() for chunk in chunks]
        total_tokens = sum(count_tokens(t) for t in texts)

        # Step 3: Embed all chunks
        embeddings = await embedding_service.embed_batch(texts)

        # Step 4: Prepare Pinecone vectors
        vectors = []
        for i, (chunk, embedding) in enumerate(zip(chunks, embeddings)):
            vector_id = f"{req.repo_id}:{req.file_path}:{chunk.line_start}:{chunk.line_end}"
            metadata = {
                "file_path": req.file_path,
                "language": req.language,
                "chunk_type": chunk.chunk_type,
                "line_start": chunk.line_start,
                "line_end": chunk.line_end,
                "repo_id": req.repo_id,
                "commit_sha": req.commit_sha,
                "content": chunk.content[:1000],  # Pinecone metadata limit
            }
            if chunk.function_name:
                metadata["function_name"] = chunk.function_name

            vectors.append({
                "id": vector_id,
                "values": embedding,
                "metadata": metadata,
            })

        # Step 5: Upsert to Pinecone in batches of 100
        index = _get_pinecone_index()
        namespace = req.repo_id

        for batch_start in range(0, len(vectors), 100):
            batch = vectors[batch_start:batch_start + 100]
            index.upsert(vectors=batch, namespace=namespace)

        # Step 6: Save symbol and import telemetry for the codebase graph
        try:
            symbols = []
            for chunk in chunks:
                if chunk.function_name:
                    symbols.append({
                        "name": chunk.function_name,
                        "type": chunk.chunk_type,
                        "line_start": chunk.line_start,
                        "line_end": chunk.line_end
                    })
            
            imports = parse_imports(req.content, req.language)
            
            r_client = _get_redis_client()
            hash_key = f"graph:{req.repo_id}:files"
            file_data = {
                "symbols": symbols,
                "imports": imports,
                "language": req.language
            }
            r_client.hset(hash_key, req.file_path, json.dumps(file_data))
            r_client.delete(f"graph:{req.repo_id}:cache")
            r_client.delete(f"graph:{req.repo_id}:tour:cache")
            
        except Exception as graph_err:
            log.warning("failed_to_save_graph_telemetry", file_path=req.file_path, error=str(graph_err))

        log.info(
            "index_file_complete",
            file_path=req.file_path,
            chunks=len(chunks),
            tokens=total_tokens,
        )

        return IndexResponse(
            chunks_processed=len(chunks),
            tokens_used=total_tokens,
            cached_hits=0,
        )

    except Exception as e:
        log.error("index_file_error", file_path=req.file_path, error=str(e))
        raise HTTPException(status_code=500, detail=f"Indexing failed: {str(e)}")


# ─── DELETE /index/namespace/{repo_id} ────────────────────────

@router.delete("/namespace/{repo_id}")
async def delete_namespace(repo_id: str) -> dict[str, bool]:
    """Delete all vectors for a repository namespace."""
    try:
        index = _get_pinecone_index()
        index.delete(delete_all=True, namespace=repo_id)
        
        # Clear graph telemetry keys in Redis
        try:
            r_client = _get_redis_client()
            r_client.delete(f"graph:{repo_id}:files")
            r_client.delete(f"graph:{repo_id}:cache")
            r_client.delete(f"graph:{repo_id}:tour:cache")
        except Exception as redis_err:
            log.warning("failed_to_clear_redis_graph_keys", repo_id=repo_id, error=str(redis_err))
            
        log.info("namespace_deleted", repo_id=repo_id)
        return {"deleted": True}
    except Exception as e:
        log.error("namespace_delete_error", repo_id=repo_id, error=str(e))
        raise HTTPException(status_code=500, detail=f"Delete failed: {str(e)}")