"""
LLM service for streaming completions with GPT-4o.
"""

from __future__ import annotations

from typing import AsyncGenerator

import structlog
from openai import AsyncOpenAI

from app.core.config import settings

log = structlog.get_logger()

SYSTEM_PROMPT_TEMPLATE = """You are DevPulse AI, an expert code intelligence assistant.
You help developers understand codebases by answering questions using the provided context.

## Rules
- Answer ONLY based on the provided code context
- If the context doesn't contain enough information, say so clearly
- Use precise file paths and line numbers in citations
- Format code snippets with proper syntax highlighting
- Be concise but thorough
- When referencing code, use the citation format: [src:file_path:Lstart-Lend]

## Repository Context
Language: {language}

## Retrieved Code Context
{context}
"""


class LLMService:
    """Handles LLM completions with streaming support."""

    def __init__(self) -> None:
        self._client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
        self._model = settings.OPENAI_CHAT_MODEL

    async def stream_completion(
        self,
        context: str,
        question: str,
        language: str = "mixed",
    ) -> AsyncGenerator[str, None]:
        """
        Stream a completion response from GPT-4o.
        Yields content chunks as they arrive.
        """
        system_prompt = SYSTEM_PROMPT_TEMPLATE.format(
            language=language,
            context=context,
        )

        try:
            stream = await self._client.chat.completions.create(
                model=self._model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": question},
                ],
                temperature=0.1,
                max_tokens=2048,
                stream=True,
            )

            async for chunk in stream:
                delta = chunk.choices[0].delta if chunk.choices else None
                if delta and delta.content:
                    yield delta.content

        except Exception as e:
            log.error("llm_stream_error", error=str(e))
            yield f"\n\n**Error:** Failed to generate response: {str(e)}"

    async def completion(
        self,
        context: str,
        question: str,
        language: str = "mixed",
    ) -> str:
        """Non-streaming completion."""
        system_prompt = SYSTEM_PROMPT_TEMPLATE.format(
            language=language,
            context=context,
        )

        response = await self._client.chat.completions.create(
            model=self._model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": question},
            ],
            temperature=0.1,
            max_tokens=2048,
        )

        return response.choices[0].message.content or ""


# Singleton
llm_service = LLMService()
