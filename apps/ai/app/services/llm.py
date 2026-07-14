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
        model: str | None = None,
    ) -> AsyncGenerator[str, None]:
        """
        Stream a completion response from the selected model.
        Yields content chunks as they arrive.
        """
        system_prompt = SYSTEM_PROMPT_TEMPLATE.format(
            language=language,
            context=context,
        )

        try:
            stream = await self._client.chat.completions.create(
                model=model or self._model,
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

    async def generate_mermaid(self, summary_text: str) -> str:
        """Generates a Mermaid.js diagram representing the code architecture."""
        system_prompt = (
            "You are an expert system architect.\n"
            "Your task is to generate a valid Mermaid.js 'graph TD' diagram summarizing the codebase architecture, modules, layers, and dependencies.\n"
            "Analyze the list of files, classes, methods, and import relations provided.\n\n"
            "## Guidelines\n"
            "1. Group related components/files into clear visual 'subgraph' boundaries (e.g. backend, frontend, components, utils, router).\n"
            "2. Draw arrows '-->' representing import dependencies or call flows between components.\n"
            "3. Keep the diagram readable, concise, and clean (limit to 12-18 core nodes, summarizing details).\n"
            "4. Return ONLY valid Mermaid syntax starting with 'graph TD' inside a code block. Do NOT write any prose or explanations."
        )

        response = await self._client.chat.completions.create(
            model=self._model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": f"Here is the directory symbol and import list:\n\n{summary_text}"},
            ],
            temperature=0.2,
            max_tokens=1500,
        )

        content = response.choices[0].message.content or ""
        import re
        m = re.search(r"```mermaid\s*(.*?)\s*```", content, re.DOTALL | re.IGNORECASE)
        if m:
            return m.group(1).strip()
        m_generic = re.search(r"```\s*(.*?)\s*```", content, re.DOTALL | re.IGNORECASE)
        if m_generic:
            return m_generic.group(1).strip()
        return content.strip()

    async def generate_tour(self, summary_text: str) -> str:
        """Generates a structured list of tour stops for onboarding a contributor."""
        system_prompt = (
            "You are an expert onboarding engineer.\n"
            "Your task is to analyze the codebase structure and create a step-by-step guided tour of the core entry points, routing, and database modules.\n"
            "Identify the 4-6 most important files a contributor should inspect first, ordering them logically from entry point (e.g. server.ts, main.py) to internal handlers.\n\n"
            "For each stop, provide:\n"
            "1. The exact file path.\n"
            "2. A descriptive title (e.g., 'API Router Root' or 'AST Code Parser Service').\n"
            "3. A concise explanation (2-3 sentences) detailing the file's responsibilities and why it is critical.\n\n"
            "Return ONLY a valid JSON list matching this schema:\n"
            '[{"file_path": "string", "title": "string", "explanation": "string"}]\n'
            "Do NOT wrap it in markdown code blocks. Do NOT output any other text or explanations."
        )

        response = await self._client.chat.completions.create(
            model=self._model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": f"Here is the codebase structure summary:\n\n{summary_text}"},
            ],
            temperature=0.2,
            max_tokens=1500,
        )

        content = response.choices[0].message.content or "[]"
        import re
        m = re.search(r"```json\s*(.*?)\s*```", content, re.DOTALL | re.IGNORECASE)
        if m:
            return m.group(1).strip()
        m_generic = re.search(r"```\s*(.*?)\s*```", content, re.DOTALL | re.IGNORECASE)
        if m_generic:
            return m_generic.group(1).strip()
        return content.strip()


# Singleton
llm_service = LLMService()
