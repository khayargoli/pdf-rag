"""Structure-aware chunking over parsed PDF elements."""

from __future__ import annotations

from app.chunking.models import ChunkDraft
from app.chunking.tokens import estimate_tokens, take_overlap_text
from app.parse.models import ParsedElement


def chunk_elements(
    elements: list[ParsedElement],
    *,
    target_tokens: int = 500,
    overlap_tokens: int = 60,
    max_table_tokens: int | None = None,
) -> list[ChunkDraft]:
    """
    Chunk by heading/section, then paragraphs.

    Tables are never split mid-cell; oversized tables split by rows with the
    header row repeated. Overlap is applied between consecutive text chunks.
    """
    if target_tokens < 1:
        raise ValueError("target_tokens must be >= 1")
    if overlap_tokens < 0:
        raise ValueError("overlap_tokens must be >= 0")

    table_limit = max_table_tokens if max_table_tokens is not None else target_tokens * 3

    chunks: list[ChunkDraft] = []
    section_title: str | None = None
    buf_parts: list[str] = []
    buf_pages: list[int] = []
    buf_tokens = 0
    pending_overlap = ""
    last_page = 1

    def flush() -> None:
        nonlocal buf_parts, buf_pages, buf_tokens, pending_overlap
        if not buf_parts:
            return
        content = "\n\n".join(p for p in buf_parts if p.strip()).strip()
        if not content:
            buf_parts, buf_pages, buf_tokens = [], [], 0
            return
        pages = buf_pages or [last_page]
        chunk = ChunkDraft(
            page_start=min(pages),
            page_end=max(pages),
            section_title=section_title,
            content=content,
            token_count=estimate_tokens(content),
            metadata={"kind": "text"},
        )
        chunks.append(chunk)
        pending_overlap = take_overlap_text(content, overlap_tokens)
        buf_parts, buf_pages, buf_tokens = [], [], 0

    for elem in elements:
        last_page = elem.page

        if elem.type == "heading":
            flush()
            section_title = elem.text.strip() or section_title
            continue

        if elem.type == "table":
            flush()
            chunks.extend(
                _chunk_table(
                    elem,
                    section_title=section_title,
                    table_limit=table_limit,
                )
            )
            pending_overlap = ""
            continue

        # paragraph
        text = elem.text.strip()
        if not text:
            continue
        tokens = estimate_tokens(text)

        # Start a new buffer with overlap from previous chunk if empty.
        if not buf_parts and pending_overlap:
            buf_parts.append(pending_overlap)
            buf_tokens = estimate_tokens(pending_overlap)

        if buf_parts and buf_tokens + tokens > target_tokens:
            flush()
            if pending_overlap:
                buf_parts.append(pending_overlap)
                buf_tokens = estimate_tokens(pending_overlap)

        # If a single paragraph is huge, split by sentences/words roughly.
        if tokens > target_tokens:
            if buf_parts:
                flush()
            for piece in _split_long_text(text, target_tokens, overlap_tokens):
                piece_tokens = estimate_tokens(piece)
                chunks.append(
                    ChunkDraft(
                        page_start=elem.page,
                        page_end=elem.page,
                        section_title=section_title,
                        content=piece,
                        token_count=piece_tokens,
                        metadata={"kind": "text", "split": "long_paragraph"},
                    )
                )
            pending_overlap = take_overlap_text(text, overlap_tokens)
            buf_parts, buf_pages, buf_tokens = [], [], 0
            continue

        buf_parts.append(text)
        buf_pages.append(elem.page)
        buf_tokens += tokens

    flush()
    return chunks


def _chunk_table(
    elem: ParsedElement,
    *,
    section_title: str | None,
    table_limit: int,
) -> list[ChunkDraft]:
    text = elem.text.strip()
    tokens = estimate_tokens(text)
    if tokens <= table_limit:
        return [
            ChunkDraft(
                page_start=elem.page,
                page_end=elem.page,
                section_title=section_title,
                content=text,
                token_count=max(1, tokens),
                metadata={"kind": "table"},
            )
        ]

    lines = text.splitlines()
    if len(lines) < 3:
        return [
            ChunkDraft(
                page_start=elem.page,
                page_end=elem.page,
                section_title=section_title,
                content=text,
                token_count=max(1, tokens),
                metadata={"kind": "table", "split": "unsplittable"},
            )
        ]

    header = lines[0]
    # Keep separator row if present (markdown tables).
    body_start = 1
    sep: str | None = None
    if len(lines) > 1:
        stripped = lines[1].replace("|", "").replace(":", "").replace(" ", "")
        if stripped and set(stripped) <= {"-"}:
            sep = lines[1]
            body_start = 2

    body = lines[body_start:]
    out: list[ChunkDraft] = []
    batch: list[str] = []

    def emit(rows: list[str]) -> None:
        parts = [header]
        if sep is not None:
            parts.append(sep)
        parts.extend(rows)
        content = "\n".join(parts).strip()
        out.append(
            ChunkDraft(
                page_start=elem.page,
                page_end=elem.page,
                section_title=section_title,
                content=content,
                token_count=estimate_tokens(content),
                metadata={"kind": "table", "split": "rows"},
            )
        )

    for row in body:
        tentative = batch + [row]
        probe_parts = [header] + ([sep] if sep else []) + tentative
        if estimate_tokens("\n".join(probe_parts)) > table_limit and batch:
            emit(batch)
            batch = [row]
        else:
            batch.append(row)
    if batch:
        emit(batch)
    return out


def _split_long_text(text: str, target_tokens: int, overlap_tokens: int) -> list[str]:
    words = text.split()
    if not words:
        return []
    pieces: list[str] = []
    start = 0
    while start < len(words):
        end = min(len(words), start + target_tokens)
        pieces.append(" ".join(words[start:end]))
        if end >= len(words):
            break
        start = max(end - overlap_tokens, start + 1)
    return pieces
