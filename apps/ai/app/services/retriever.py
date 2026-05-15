"""
Hybrid retriever: Dense (Pinecone) + BM25 keyword search + Reciprocal Rank Fusion.
"""

from __future__ import annotations

import math
import re
from collections import defaultdict
from dataclasses import dataclass
from typing import Optional

import structlog
from pinecone import Pinecone

from app.core.config import settings

log = structlog.get_logger()


@dataclass
class RetrievedChunk:
    """A single retrieved chunk with score and metadata."""
    id: str
    content: str
    file_path: str
    language: str
    chunk_type: str
    line_start: int
    line_end: int
    function_name: Optional[str]
    commit_sha: str
    score: float = 0.0


class HybridRetriever:
    """Combines dense vector search with BM25 keyword search via RRF."""

    def __init__(self) -> None:
        self._pc: Optional[Pinecone] = None

    def _get_index(self):
        if self._pc is None:
            self._pc = Pinecone(api_key=settings.PINECONE_API_KEY)
        return self._pc.Index(settings.PINECONE_INDEX_NAME)

    async def dense_search(
        self,
        embedding: list[float],
        repo_id: str,
        top_k: int = 20,
    ) -> list[RetrievedChunk]:
        """Query Pinecone for nearest neighbors."""
        index = self._get_index()
        results = index.query(
            vector=embedding,
            namespace=repo_id,
            top_k=top_k,
            include_metadata=True,
        )

        chunks: list[RetrievedChunk] = []
        for match in results.get("matches", []):
            meta = match.get("metadata", {})
            chunks.append(RetrievedChunk(
                id=match["id"],
                content=meta.get("content", ""),
                file_path=meta.get("file_path", ""),
                language=meta.get("language", ""),
                chunk_type=meta.get("chunk_type", "block"),
                line_start=meta.get("line_start", 0),
                line_end=meta.get("line_end", 0),
                function_name=meta.get("function_name"),
                commit_sha=meta.get("commit_sha", ""),
                score=match.get("score", 0.0),
            ))

        return chunks

    def bm25_search(
        self,
        query_text: str,
        candidates: list[RetrievedChunk],
    ) -> list[RetrievedChunk]:
        """
        In-memory BM25 keyword search over candidate chunks.
        Uses symbol names and content for matching.
        """
        query_tokens = _tokenize(query_text)
        if not query_tokens or not candidates:
            return candidates

        # Build document frequency
        N = len(candidates)
        df: dict[str, int] = defaultdict(int)
        doc_tokens: list[list[str]] = []

        for chunk in candidates:
            searchable = f"{chunk.function_name or ''} {chunk.file_path} {chunk.content}"
            tokens = _tokenize(searchable)
            doc_tokens.append(tokens)
            seen = set(tokens)
            for t in seen:
                df[t] += 1

        avg_dl = sum(len(dt) for dt in doc_tokens) / max(N, 1)
        k1 = 1.5
        b = 0.75

        scored: list[tuple[float, int]] = []
        for i, tokens in enumerate(doc_tokens):
            score = 0.0
            dl = len(tokens)
            tf_map: dict[str, int] = defaultdict(int)
            for t in tokens:
                tf_map[t] += 1

            for qt in query_tokens:
                if qt not in df:
                    continue
                idf = math.log((N - df[qt] + 0.5) / (df[qt] + 0.5) + 1.0)
                tf = tf_map.get(qt, 0)
                tf_norm = (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl / avg_dl))
                score += idf * tf_norm

            scored.append((score, i))

        scored.sort(key=lambda x: x[0], reverse=True)

        result: list[RetrievedChunk] = []
        for score, idx in scored:
            chunk = candidates[idx]
            chunk.score = score
            result.append(chunk)

        return result

    def rrf_fusion(
        self,
        dense_results: list[RetrievedChunk],
        bm25_results: list[RetrievedChunk],
        k: int = 60,
    ) -> list[RetrievedChunk]:
        """
        Reciprocal Rank Fusion: merge two ranked lists.
        Score = sum(1 / (k + rank_i)) for each list.
        """
        scores: dict[str, float] = defaultdict(float)
        chunk_map: dict[str, RetrievedChunk] = {}

        for rank, chunk in enumerate(dense_results):
            scores[chunk.id] += 1.0 / (k + rank + 1)
            chunk_map[chunk.id] = chunk

        for rank, chunk in enumerate(bm25_results):
            scores[chunk.id] += 1.0 / (k + rank + 1)
            if chunk.id not in chunk_map:
                chunk_map[chunk.id] = chunk

        sorted_ids = sorted(scores.keys(), key=lambda cid: scores[cid], reverse=True)

        result: list[RetrievedChunk] = []
        for cid in sorted_ids:
            chunk = chunk_map[cid]
            chunk.score = scores[cid]
            result.append(chunk)

        return result

    def build_context_prompt(self, chunks: list[RetrievedChunk]) -> str:
        """Format retrieved chunks into a context string for the LLM."""
        if not chunks:
            return "No relevant code found."

        parts: list[str] = []
        for i, chunk in enumerate(chunks):
            header = f"[{i+1}] {chunk.file_path}"
            if chunk.function_name:
                header += f" → {chunk.function_name}()"
            header += f" (L{chunk.line_start}-L{chunk.line_end})"

            parts.append(f"{header}\n```{chunk.language}\n{chunk.content}\n```")

        return "\n\n".join(parts)


def _tokenize(text: str) -> list[str]:
    """Simple whitespace + camelCase tokenizer."""
    # Split camelCase and snake_case
    text = re.sub(r"([a-z])([A-Z])", r"\1 \2", text)
    text = text.replace("_", " ").replace("-", " ").replace(".", " ")
    tokens = text.lower().split()
    # Filter very short tokens
    return [t for t in tokens if len(t) >= 2]


# Singleton
hybrid_retriever = HybridRetriever()
