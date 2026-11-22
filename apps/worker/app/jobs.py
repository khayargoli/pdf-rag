"""Process a claimed ingestion job: download → parse → chunk → embed → store."""

from __future__ import annotations

import asyncio
import time
from pathlib import Path

from app.chunking import chunk_elements
from app.chunks_store import replace_document_chunks
from app.config import Settings
from app.db import (
    ClaimedJob,
    connect,
    mark_job_failed,
    mark_job_retry,
    mark_job_succeeded,
)
from app.embeddings import EmbeddingError, VoyageEmbeddingClient
from app.logging_utils import log_event
from app.parse import PdfParseError, parse_pdf
from app.storage import StorageDownloadError, download_pdf_to_temp


async def process_job(settings: Settings, job: ClaimedJob) -> None:
    started = time.perf_counter()
    log_event(
        "job_started",
        job_id=str(job.id),
        document_id=str(job.document_id),
        attempts=job.attempts,
        filename=job.filename,
    )

    temp_path: Path | None = None
    try:
        temp_path = await asyncio.to_thread(download_pdf_to_temp, settings, job.storage_path)
        size_bytes = temp_path.stat().st_size

        result = await asyncio.to_thread(
            parse_pdf,
            temp_path,
            max_pages=settings.max_pdf_pages,
            min_chars_per_page=settings.min_chars_per_page,
        )

        drafts = chunk_elements(
            result.elements,
            target_tokens=settings.chunk_target_tokens,
            overlap_tokens=settings.chunk_overlap_tokens,
        )
        document_title = Path(job.filename).stem
        embed_inputs = [c.embedding_input(document_title) for c in drafts]

        embedder = VoyageEmbeddingClient(settings)
        embeddings = (
            await asyncio.to_thread(embedder.embed_documents, embed_inputs)
            if embed_inputs
            else []
        )

        with connect(settings) as conn:
            chunk_count = replace_document_chunks(
                conn,
                document_id=job.document_id,
                user_id=job.user_id,
                chunks=drafts,
                embeddings=embeddings,
            )
            mark_job_succeeded(conn, job, page_count=result.page_count)

        duration_ms = int((time.perf_counter() - started) * 1000)
        log_event(
            "job_succeeded",
            job_id=str(job.id),
            document_id=str(job.document_id),
            duration_ms=duration_ms,
            size_bytes=size_bytes,
            page_count=result.page_count,
            element_count=len(result.elements),
            chunk_count=chunk_count,
            low_text_pages=result.low_text_pages,
        )
    except Exception as exc:  # noqa: BLE001 — boundary: convert to retry/fail
        message = _safe_error_message(exc)
        duration_ms = int((time.perf_counter() - started) * 1000)
        log_event(
            "job_failed",
            job_id=str(job.id),
            document_id=str(job.document_id),
            attempts=job.attempts,
            duration_ms=duration_ms,
            error=message,
        )

        with connect(settings) as conn:
            if job.attempts >= settings.max_job_attempts:
                mark_job_failed(conn, job, message)
            else:
                mark_job_retry(conn, job, message)
                backoff = settings.retry_backoff_base_seconds * (2 ** (job.attempts - 1))
                log_event(
                    "job_retry_scheduled",
                    job_id=str(job.id),
                    document_id=str(job.document_id),
                    backoff_seconds=backoff,
                )
                await asyncio.sleep(backoff)
    finally:
        if temp_path is not None:
            temp_path.unlink(missing_ok=True)


def _safe_error_message(exc: Exception) -> str:
    if isinstance(exc, (StorageDownloadError, PdfParseError, EmbeddingError)):
        return str(exc)
    return f"{type(exc).__name__}: {exc}"
