"""Chunk models produced before embedding/storage."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class ChunkDraft:
    page_start: int
    page_end: int
    section_title: str | None
    content: str
    token_count: int
    metadata: dict[str, Any] = field(default_factory=dict)

    def embedding_input(self, document_title: str) -> str:
        """Text sent to the embedder (context line + clean content)."""
        section = self.section_title or ""
        header = f"Document: {document_title}"
        if section:
            header = f"{header} | Section: {section}"
        return f"{header}\n\n{self.content}"
