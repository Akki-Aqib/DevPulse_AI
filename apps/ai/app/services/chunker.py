"""
AST-aware code chunking service.
Uses tree-sitter for supported languages, falls back to sliding window.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Optional

import structlog
import tiktoken

log = structlog.get_logger()

# tiktoken encoder for counting tokens
_encoder = tiktoken.get_encoding("cl100k_base")

MAX_CHUNK_TOKENS = 512
OVERLAP_TOKENS = 50
IMPORT_CONTEXT_LINES = 20


@dataclass
class CodeChunk:
    """A single chunk of code with metadata."""
    content: str
    chunk_type: str  # "function" | "class" | "method" | "module" | "block"
    line_start: int
    line_end: int
    function_name: Optional[str] = None
    token_count: int = 0
    import_context: str = ""

    def with_context(self) -> str:
        """Return chunk content prefixed with import context."""
        if self.import_context:
            return f"{self.import_context}\n\n{self.content}"
        return self.content


def count_tokens(text: str) -> int:
    """Count tokens using cl100k_base encoding."""
    return len(_encoder.encode(text))


# ─── Tree-sitter based chunking ───────────────────────────────

# Node types to extract per language
LANGUAGE_EXTRACTORS: dict[str, list[str]] = {
    "python": [
        "function_definition",
        "class_definition",
        "decorated_definition",
    ],
    "javascript": [
        "function_declaration",
        "class_declaration",
        "method_definition",
        "arrow_function",
        "export_statement",
    ],
    "typescript": [
        "function_declaration",
        "class_declaration",
        "method_definition",
        "arrow_function",
        "export_statement",
        "interface_declaration",
        "type_alias_declaration",
    ],
    "go": [
        "function_declaration",
        "method_declaration",
        "type_declaration",
    ],
    "rust": [
        "function_item",
        "impl_item",
        "struct_item",
        "enum_item",
        "trait_item",
    ],
    "java": [
        "method_declaration",
        "class_declaration",
        "interface_declaration",
        "constructor_declaration",
    ],
}

SUPPORTED_LANGUAGES = set(LANGUAGE_EXTRACTORS.keys())


def _try_tree_sitter_available() -> bool:
    """Check if tree-sitter is available."""
    try:
        import tree_sitter  # noqa: F401
        return True
    except ImportError:
        return False


_TREE_SITTER_AVAILABLE = _try_tree_sitter_available()


def _get_import_context(source: str) -> str:
    """Extract the first N lines (typically imports) as context."""
    lines = source.split("\n")
    context_lines = lines[:IMPORT_CONTEXT_LINES]
    # Filter to only import/require/use lines
    import_lines = [
        line for line in context_lines
        if re.match(r"^\s*(import |from |require\(|use |#include|using )", line)
    ]
    return "\n".join(import_lines) if import_lines else ""


def _extract_function_name(node_text: str, language: str) -> Optional[str]:
    """Try to extract function/class name from the first line."""
    first_line = node_text.split("\n")[0].strip()

    patterns = [
        r"(?:async\s+)?(?:def|function|fn|func)\s+(\w+)",
        r"class\s+(\w+)",
        r"(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=",
        r"(?:public|private|protected)?\s*(?:static\s+)?(\w+)\s*\(",
        r"interface\s+(\w+)",
        r"type\s+(\w+)",
    ]

    for pattern in patterns:
        match = re.search(pattern, first_line)
        if match:
            return match.group(1)

    return None


class ASTChunker:
    """Chunks code using tree-sitter AST parsing."""

    def __init__(self) -> None:
        self._parsers: dict[str, object] = {}

    def _get_parser(self, language: str) -> Optional[object]:
        """Get or create a tree-sitter parser for the language."""
        if not _TREE_SITTER_AVAILABLE:
            return None

        if language in self._parsers:
            return self._parsers[language]

        try:
            import tree_sitter
            from tree_sitter import Language

            # Try to load language grammar
            lang_module_name = f"tree_sitter_{language}"
            lang_module = __import__(lang_module_name)
            lang = Language(lang_module.language())

            parser = tree_sitter.Parser(lang)
            self._parsers[language] = parser
            return parser
        except (ImportError, Exception) as e:
            log.debug("tree_sitter_language_unavailable", language=language, error=str(e))
            return None

    def chunk(self, source: str, language: str) -> list[CodeChunk]:
        """Chunk source code using AST if possible, fallback otherwise."""
        if language not in SUPPORTED_LANGUAGES:
            log.debug("unsupported_language_fallback", language=language)
            return FallbackChunker.chunk(source, language)

        parser = self._get_parser(language)
        if parser is None:
            log.debug("no_parser_fallback", language=language)
            return FallbackChunker.chunk(source, language)

        try:
            return self._ast_chunk(parser, source, language)
        except Exception as e:
            log.warn("ast_chunking_failed_fallback", language=language, error=str(e))
            return FallbackChunker.chunk(source, language)

    def _ast_chunk(self, parser: object, source: str, language: str) -> list[CodeChunk]:
        """Extract chunks via AST node traversal."""
        tree = parser.parse(source.encode("utf-8"))  # type: ignore
        root = tree.root_node  # type: ignore
        extractable_types = LANGUAGE_EXTRACTORS.get(language, [])
        import_context = _get_import_context(source)

        chunks: list[CodeChunk] = []
        visited_ranges: set[tuple[int, int]] = set()

        def visit(node: object) -> None:
            node_type = getattr(node, "type", "")
            start_point = getattr(node, "start_point", (0, 0))
            end_point = getattr(node, "end_point", (0, 0))
            children = getattr(node, "children", [])

            if node_type in extractable_types:
                line_start = start_point[0] + 1
                line_end = end_point[0] + 1
                range_key = (line_start, line_end)

                if range_key not in visited_ranges:
                    node_text = getattr(node, "text", b"").decode("utf-8", errors="replace")
                    tokens = count_tokens(node_text)

                    if tokens <= MAX_CHUNK_TOKENS:
                        func_name = _extract_function_name(node_text, language)
                        chunk = CodeChunk(
                            content=node_text,
                            chunk_type=_classify_node_type(node_type),
                            line_start=line_start,
                            line_end=line_end,
                            function_name=func_name,
                            token_count=tokens,
                            import_context=import_context,
                        )
                        chunks.append(chunk)
                        visited_ranges.add(range_key)
                    else:
                        # Node too large — try children, or sliding window
                        for child in children:
                            visit(child)

                        if not any(
                            (s, e) in visited_ranges
                            for s in range(line_start, line_end + 1)
                            for e in range(line_start, line_end + 1)
                            if (s, e) != range_key
                        ):
                            sub_chunks = FallbackChunker.chunk(node_text, language)
                            for sc in sub_chunks:
                                sc.line_start += line_start - 1
                                sc.line_end += line_start - 1
                                sc.import_context = import_context
                                chunks.append(sc)
                            visited_ranges.add(range_key)
                    return

            for child in children:
                visit(child)

        visit(root)

        # If AST extracted nothing, fall back
        if not chunks:
            return FallbackChunker.chunk(source, language)

        return chunks


def _classify_node_type(node_type: str) -> str:
    """Map tree-sitter node type to our chunk_type enum."""
    if "function" in node_type or "method" in node_type or "fn" in node_type:
        return "function"
    if "class" in node_type:
        return "class"
    if "interface" in node_type or "type" in node_type:
        return "function"
    if "impl" in node_type or "trait" in node_type:
        return "class"
    return "block"


class FallbackChunker:
    """Sliding window chunker for unsupported languages."""

    @staticmethod
    def chunk(source: str, language: str = "plaintext") -> list[CodeChunk]:
        """Chunk source using sliding window with token-based sizing."""
        lines = source.split("\n")
        chunks: list[CodeChunk] = []

        if not lines:
            return chunks

        import_context = _get_import_context(source)

        current_chunk_lines: list[str] = []
        current_start = 1
        current_tokens = 0

        for i, line in enumerate(lines):
            line_tokens = count_tokens(line)
            if current_tokens + line_tokens > MAX_CHUNK_TOKENS and current_chunk_lines:
                content = "\n".join(current_chunk_lines)
                chunks.append(CodeChunk(
                    content=content,
                    chunk_type="block",
                    line_start=current_start,
                    line_end=current_start + len(current_chunk_lines) - 1,
                    token_count=current_tokens,
                    import_context=import_context,
                ))

                # Overlap: keep last few lines
                overlap_lines: list[str] = []
                overlap_tokens = 0
                for prev_line in reversed(current_chunk_lines):
                    lt = count_tokens(prev_line)
                    if overlap_tokens + lt > OVERLAP_TOKENS:
                        break
                    overlap_lines.insert(0, prev_line)
                    overlap_tokens += lt

                current_chunk_lines = overlap_lines
                current_start = i + 1 - len(overlap_lines)
                current_tokens = overlap_tokens

            current_chunk_lines.append(line)
            current_tokens += line_tokens

        # Last chunk
        if current_chunk_lines:
            content = "\n".join(current_chunk_lines)
            chunks.append(CodeChunk(
                content=content,
                chunk_type="block",
                line_start=current_start,
                line_end=current_start + len(current_chunk_lines) - 1,
                token_count=count_tokens(content),
                import_context=import_context,
            ))

        return chunks


# Singleton instance
ast_chunker = ASTChunker()
fallback_chunker = FallbackChunker()
