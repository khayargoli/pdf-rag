"""Intermediate parse structures for Phase 4."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

ElementType = Literal["paragraph", "heading", "table"]
ExtractionMethod = Literal["text", "low_text"]


@dataclass(frozen=True)
class ParsedElement:
    page: int  # 1-based
    type: ElementType
    text: str


@dataclass
class PageMeta:
    page: int
    extraction_method: ExtractionMethod
    char_count: int


@dataclass
class ParseResult:
    page_count: int
    elements: list[ParsedElement] = field(default_factory=list)
    pages: list[PageMeta] = field(default_factory=list)

    @property
    def low_text_pages(self) -> list[int]:
        return [p.page for p in self.pages if p.extraction_method == "low_text"]
