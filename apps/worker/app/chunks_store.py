"""Persist chunks + embeddings for a document (idempotent replace)."""

from __future__ import annotations

from uuid import UUID

import psycopg
from psycopg.types.json import Jsonb

from app.chunking.models import ChunkDraft


def replace_document_chunks(
    conn: psycopg.Connection,
    *,
    document_id: UUID,
    user_id: UUID,
    chunks: list[ChunkDraft],
    embeddings: list[list[float]],
) -> int:
    """Delete existing chunks for the document, then insert the new set in one transaction."""
    if len(chunks) != len(embeddings):
        raise ValueError("chunks and embeddings length mismatch")

    with conn.cursor() as cur:
        cur.execute(
            "delete from public.chunks where document_id = %s",
            (document_id,),
        )

        if chunks:
            rows = []
            for chunk, embedding in zip(chunks, embeddings, strict=True):
                rows.append(
                    (
                        document_id,
                        user_id,
                        chunk.page_start,
                        chunk.page_end,
                        chunk.section_title,
                        chunk.content,
                        chunk.token_count,
                        _vector_literal(embedding),
                        Jsonb(chunk.metadata),
                    )
                )

            cur.executemany(
                """
                insert into public.chunks (
                  document_id,
                  user_id,
                  page_start,
                  page_end,
                  section_title,
                  content,
                  token_count,
                  embedding,
                  metadata
                )
                values (
                  %s, %s, %s, %s, %s, %s, %s, %s::extensions.vector, %s
                )
                """,
                rows,
            )

    conn.commit()
    return len(chunks)


def _vector_literal(values: list[float]) -> str:
    # pgvector text input: [0.1,0.2,...]
    return "[" + ",".join(f"{v:.8f}" for v in values) + "]"
