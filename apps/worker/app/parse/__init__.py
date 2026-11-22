"""PDF parsing package (Phase 4)."""

from app.parse.errors import (
    PdfCorruptError,
    PdfEncryptedError,
    PdfParseError,
    PdfTooManyPagesError,
)
from app.parse.extract import parse_pdf
from app.parse.models import PageMeta, ParsedElement, ParseResult

__all__ = [
    "PageMeta",
    "ParsedElement",
    "ParseResult",
    "PdfCorruptError",
    "PdfEncryptedError",
    "PdfParseError",
    "PdfTooManyPagesError",
    "parse_pdf",
]
