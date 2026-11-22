"""Per-page PDF extraction with reading-order blocks and table handling."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path

import pymupdf

# pymupdf>=1.26 may print a one-time layout package suggestion.
logging.getLogger("pymupdf").setLevel(logging.ERROR)

from app.parse.errors import PdfCorruptError, PdfEncryptedError, PdfTooManyPagesError
from app.parse.headers import detect_repeating_lines, filter_repeating_lines
from app.parse.models import PageMeta, ParsedElement, ParseResult
from app.parse.normalize import normalize_preserve_newlines, normalize_text
from app.parse.tables import extract_tables, rects_overlap


@dataclass(frozen=True)
class _RawBlock:
    bbox: tuple[float, float, float, float]
    text: str
    max_font_size: float
    is_bold: bool


def parse_pdf(
    path: Path | str,
    *,
    max_pages: int = 500,
    min_chars_per_page: int = 40,
) -> ParseResult:
    """Parse a PDF into ordered elements. OCR is not used (Phase 4 choice)."""
    pdf_path = Path(path)
    try:
        doc = pymupdf.open(pdf_path)
    except Exception as exc:  # noqa: BLE001
        raise PdfCorruptError(str(exc)) from exc

    try:
        if doc.is_encrypted:
            # Some PDFs are marked encrypted but open with an empty password.
            if not doc.authenticate(""):
                raise PdfEncryptedError()

        page_count = doc.page_count
        if page_count <= 0:
            raise PdfCorruptError("document has no pages")
        if page_count > max_pages:
            raise PdfTooManyPagesError(page_count, max_pages)

        # Pass 1: collect edge lines for header/footer detection + raw blocks.
        per_page_blocks: list[list[_RawBlock]] = []
        per_page_tables: list[list[tuple[tuple[float, float, float, float], str]]] = []
        page_line_lists: list[list[str]] = []
        page_char_counts: list[int] = []

        for page_index in range(page_count):
            page = doc.load_page(page_index)
            tables = extract_tables(page)
            table_payload = [(t.bbox, t.markdown) for t in tables]
            blocks = _extract_text_blocks(page, table_bboxes=[t.bbox for t in tables])
            lines = [line for block in blocks for line in block.text.splitlines() if line.strip()]
            char_count = sum(len(b.text) for b in blocks) + sum(len(md) for _, md in table_payload)

            per_page_blocks.append(blocks)
            per_page_tables.append(table_payload)
            page_line_lists.append(lines)
            page_char_counts.append(char_count)

        repeating = detect_repeating_lines(page_line_lists)

        # Pass 2: build elements with headers stripped + heading heuristics.
        elements: list[ParsedElement] = []
        pages_meta: list[PageMeta] = []
        body_font_sizes = [
            b.max_font_size
            for blocks in per_page_blocks
            for b in blocks
            if b.max_font_size > 0
        ]
        median_font = _median(body_font_sizes) if body_font_sizes else 11.0

        for page_index in range(page_count):
            page_no = page_index + 1
            char_count = page_char_counts[page_index]
            method = "text" if char_count >= min_chars_per_page else "low_text"
            pages_meta.append(
                PageMeta(page=page_no, extraction_method=method, char_count=char_count)
            )

            page_elements = _merge_page_elements(
                page_no=page_no,
                blocks=per_page_blocks[page_index],
                tables=per_page_tables[page_index],
                repeating=repeating,
                median_font=median_font,
            )
            elements.extend(page_elements)

        return ParseResult(page_count=page_count, elements=elements, pages=pages_meta)
    finally:
        doc.close()


def _extract_text_blocks(
    page: pymupdf.Page,
    *,
    table_bboxes: list[tuple[float, float, float, float]],
) -> list[_RawBlock]:
    data = page.get_text("dict", flags=pymupdf.TEXTFLAGS_TEXT, sort=True)
    raw: list[_RawBlock] = []

    for block in data.get("blocks", []):
        if block.get("type") != 0:
            continue
        bbox = tuple(float(x) for x in block["bbox"])
        if any(rects_overlap(bbox, tb) for tb in table_bboxes):  # type: ignore[arg-type]
            continue

        lines_text: list[str] = []
        font_sizes: list[float] = []
        bold = False
        for line in block.get("lines", []):
            spans = line.get("spans", [])
            parts: list[str] = []
            for span in spans:
                text = span.get("text", "")
                if not text:
                    continue
                parts.append(text)
                size = float(span.get("size") or 0)
                if size:
                    font_sizes.append(size)
                font_name = (span.get("font") or "").lower()
                if "bold" in font_name or (span.get("flags", 0) & 2**4):
                    bold = True
            if parts:
                lines_text.append("".join(parts).strip())

        text = "\n".join(t for t in lines_text if t)
        if not text.strip():
            continue
        raw.append(
            _RawBlock(
                bbox=bbox,  # type: ignore[arg-type]
                text=text,
                max_font_size=max(font_sizes) if font_sizes else 0.0,
                is_bold=bold,
            )
        )

    return _sort_reading_order(raw, page_width=float(page.rect.width))


def _sort_reading_order(blocks: list[_RawBlock], *, page_width: float) -> list[_RawBlock]:
    if len(blocks) <= 1:
        return blocks

    mid_x = page_width / 2
    left = [b for b in blocks if (b.bbox[0] + b.bbox[2]) / 2 < mid_x - 20]
    right = [b for b in blocks if (b.bbox[0] + b.bbox[2]) / 2 >= mid_x - 20]

    # Only treat as two columns when both sides have a meaningful amount of content.
    if len(left) >= 2 and len(right) >= 2:
        left_sorted = sorted(left, key=lambda b: (b.bbox[1], b.bbox[0]))
        right_sorted = sorted(right, key=lambda b: (b.bbox[1], b.bbox[0]))
        return left_sorted + right_sorted

    return sorted(blocks, key=lambda b: (b.bbox[1], b.bbox[0]))


def _merge_page_elements(
    *,
    page_no: int,
    blocks: list[_RawBlock],
    tables: list[tuple[tuple[float, float, float, float], str]],
    repeating: set[str],
    median_font: float,
) -> list[ParsedElement]:
    items: list[tuple[float, float, ParsedElement]] = []

    for bbox, markdown in tables:
        text = normalize_preserve_newlines(markdown)
        if text:
            items.append((bbox[1], bbox[0], ParsedElement(page=page_no, type="table", text=text)))

    # Decide once per page whether stripping would remove all body text.
    all_lines = [ln for block in blocks for ln in block.text.splitlines() if ln.strip()]
    apply_strip = bool(filter_repeating_lines(all_lines, repeating))

    for block in blocks:
        lines = [ln for ln in block.text.splitlines() if ln.strip()]
        if apply_strip:
            lines = [
                ln
                for ln in lines
                if " ".join(ln.split()).strip().lower() not in repeating
            ]
        if not lines:
            continue
        text = normalize_text("\n".join(lines))
        if not text:
            continue
        elem_type = "heading" if _is_heading(block, text, median_font) else "paragraph"
        items.append(
            (block.bbox[1], block.bbox[0], ParsedElement(page=page_no, type=elem_type, text=text))
        )

    items.sort(key=lambda item: (item[0], item[1]))
    return [item[2] for item in items]


def _is_heading(block: _RawBlock, text: str, median_font: float) -> bool:
    if len(text) > 160 or "\n" in text:
        return False
    larger = block.max_font_size >= median_font * 1.25 and block.max_font_size > 0
    return bool(larger or (block.is_bold and len(text) <= 80))


def _median(values: list[float]) -> float:
    ordered = sorted(values)
    mid = len(ordered) // 2
    if len(ordered) % 2:
        return ordered[mid]
    return (ordered[mid - 1] + ordered[mid]) / 2
