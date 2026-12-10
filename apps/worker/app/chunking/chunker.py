"""Structure-aware chunking over parsed PDF elements via LangChain splitters."""

from __future__ import annotations

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.chunking.models import ChunkDraft
from app.chunking.tokens import estimate_tokens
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

    Text runs are split with LangChain ``RecursiveCharacterTextSplitter`` using
    the same token estimator as before. Tables are never split mid-cell;
    oversized tables split by rows with the header row repeated.
    """
    if target_tokens < 1:
        raise ValueError("target_tokens must be >= 1")
    if overlap_tokens < 0:
        raise ValueError("overlap_tokens must be >= 0")

    table_limit = max_table_tokens if max_table_tokens is not None else target_tokens * 3
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=target_tokens,
        chunk_overlap=overlap_tokens,
        length_function=estimate_tokens,
        separators=["\n\n", "\n", ". ", " ", ""],
        keep_separator=False,
    )

    chunks: list[ChunkDraft] = []
    section_title: str | None = None
    buf_parts: list[str] = []
    buf_pages: list[int] = []
    last_page = 1

    def flush_text() -> None:
        nonlocal buf_parts, buf_pages
        if not buf_parts:
            return
        content = "\n\n".join(p for p in buf_parts if p.strip()).strip()
        if not content:
            buf_parts, buf_pages = [], []
            return

        pages = buf_pages or [last_page]
        page_start = min(pages)
        page_end = max(pages)
        docs = splitter.create_documents(
            [content],
            metadatas=[
                {
                    "section_title": section_title,
                    "page_start": page_start,
                    "page_end": page_end,
                    "kind": "text",
                }
            ],
        )
        for doc in docs:
            piece = doc.page_content.strip()
            if not piece:
                continue
            meta = dict(doc.metadata)
            meta["splitter"] = "langchain.RecursiveCharacterTextSplitter"
            chunks.append(
                ChunkDraft(
                    page_start=int(meta.get("page_start", page_start)),
                    page_end=int(meta.get("page_end", page_end)),
                    section_title=meta.get("section_title"),
                    content=piece,
                    token_count=estimate_tokens(piece),
                    metadata=meta,
                )
            )
        buf_parts, buf_pages = [], []

    for elem in elements:
        last_page = elem.page

        if elem.type == "heading":
            flush_text()
            section_title = elem.text.strip() or section_title
            continue

        if elem.type == "table":
            flush_text()
            chunks.extend(
                _chunk_table(
                    elem,
                    section_title=section_title,
                    table_limit=table_limit,
                )
            )
            continue

        text = elem.text.strip()
        if not text:
            continue
        buf_parts.append(text)
        buf_pages.append(elem.page)

    flush_text()
    return chunks


def _chunk_table(
    elem: ParsedElement,
    *,
    section_title: str | None,
    table_limit: int,
) -> list[ChunkDraft]:
    """Keep tables intact when possible; split oversized markdown tables by rows."""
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
