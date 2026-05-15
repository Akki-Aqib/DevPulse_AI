"""
Embedding service with OpenAI text-embedding-3-large and Redis caching.
"""

from __future__ import annotations

import hashlib
from typing import Optional

import structlog
from openai import AsyncOpenAI
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type
import redis.asyncio as aioredis
import json

from app.core.config import settings

log = structlog.get_logger()

EMBEDDING_DIM = 3072
BATCH_SIZE = 100
CACHE_TTL = 7 * 24 * 3600  # 7 days


def _cache_key(text: str) -> str:
    """Generate a Redis cache key from text content hash."""
    h = hashlib.sha256(text.encode("utf-8")).hexdigest()
    return f"emb:{h}"


class EmbeddingService:
    """Handles embedding generation with caching."""

    def __init__(self) -> None:
        self._client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
        self._redis: Optional[aioredis.Redis] = None
        self._model = settings.OPENAI_EMBEDDING_MODEL

    async def _get_redis(self) -> aioredis.Redis:
        if self._redis is None:
            self._redis = aioredis.from_url(
                settings.REDIS_URL,
                decode_responses=True,
            )
        return self._redis

    async def _get_cached(self, key: str) -> Optional[list[float]]:
        """Try to retrieve cached embedding from Redis."""
        try:
            r = await self._get_redis()
            data = await r.get(key)
            if data is not None:
                return json.loads(data)
        except Exception as e:
            log.debug("cache_get_error", key=key, error=str(e))
        return None

    async def _set_cached(self, key: str, embedding: list[float]) -> None:
        """Cache embedding in Redis with TTL."""
        try:
            r = await self._get_redis()
            await r.setex(key, CACHE_TTL, json.dumps(embedding))
        except Exception as e:
            log.debug("cache_set_error", key=key, error=str(e))

    @retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=1, min=2, max=30),
        retry=retry_if_exception_type(Exception),
        reraise=True,
    )
    async def _call_openai(self, texts: list[str]) -> list[list[float]]:
        """Call OpenAI embedding API with retry logic."""
        response = await self._client.embeddings.create(
            model=self._model,
            input=texts,
            dimensions=EMBEDDING_DIM,
        )
        return [item.embedding for item in response.data]

    async def embed_batch(self, texts: list[str]) -> list[list[float]]:
        """
        Embed a batch of texts. Checks Redis cache first,
        only calls OpenAI for cache misses.
        Returns embeddings in the same order as input texts.
        """
        results: list[Optional[list[float]]] = [None] * len(texts)
        uncached_indices: list[int] = []
        cache_hits = 0

        # Check cache for each text
        for i, text in enumerate(texts):
            key = _cache_key(text)
            cached = await self._get_cached(key)
            if cached is not None:
                results[i] = cached
                cache_hits += 1
            else:
                uncached_indices.append(i)

        if cache_hits > 0:
            log.info("embedding_cache_hits", hits=cache_hits, total=len(texts))

        # Batch embed uncached texts
        if uncached_indices:
            uncached_texts = [texts[i] for i in uncached_indices]

            all_embeddings: list[list[float]] = []
            for batch_start in range(0, len(uncached_texts), BATCH_SIZE):
                batch = uncached_texts[batch_start:batch_start + BATCH_SIZE]
                embeddings = await self._call_openai(batch)
                all_embeddings.extend(embeddings)

            # Store results and cache them
            for idx, embedding in zip(uncached_indices, all_embeddings):
                results[idx] = embedding
                key = _cache_key(texts[idx])
                await self._set_cached(key, embedding)

        # All results should be filled now
        return [r for r in results if r is not None]

    async def embed_single(self, text: str) -> list[float]:
        """Embed a single text string."""
        result = await self.embed_batch([text])
        return result[0]

    async def close(self) -> None:
        """Clean up Redis connection."""
        if self._redis is not None:
            await self._redis.close()


# Singleton
embedding_service = EmbeddingService()
