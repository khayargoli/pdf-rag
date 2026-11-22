"""Postgres helpers for claiming and updating ingestion jobs."""

from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass
from typing import Iterator
from uuid import UUID

import psycopg
from psycopg.rows import dict_row

from app.config import Settings


@dataclass(frozen=True)
class ClaimedJob:
    id: UUID
    document_id: UUID
    user_id: UUID
    attempts: int
    storage_path: str
    filename: str


@contextmanager
def connect(settings: Settings) -> Iterator[psycopg.Connection]:
    with psycopg.connect(settings.database_url, row_factory=dict_row) as conn:
        yield conn


def recover_stale_jobs(conn: psycopg.Connection, stale_seconds: int) -> list[UUID]:
    """Re-queue jobs stuck in processing longer than stale_seconds."""
    with conn.cursor() as cur:
        cur.execute(
            """
            with stale as (
              update public.ingestion_jobs
              set
                status = 'queued',
                locked_at = null,
                last_error = coalesce(last_error, 'Recovered stale processing lock'),
                updated_at = now()
              where status = 'processing'
                and locked_at is not null
                and locked_at < now() - make_interval(secs => %s)
              returning id, document_id
            ),
            _docs as (
              update public.documents d
              set
                status = 'queued',
                error_message = null,
                updated_at = now()
              from stale
              where d.id = stale.document_id
                and d.status = 'processing'
              returning d.id
            )
            select id from stale
            """,
            (stale_seconds,),
        )
        rows = cur.fetchall()
    conn.commit()
    return [row["id"] for row in rows]


def claim_job(conn: psycopg.Connection) -> ClaimedJob | None:
    """Claim one queued job with FOR UPDATE SKIP LOCKED."""
    with conn.cursor() as cur:
        cur.execute(
            """
            with next_job as (
              select id
              from public.ingestion_jobs
              where status = 'queued'
              order by created_at asc
              for update skip locked
              limit 1
            ),
            claimed as (
              update public.ingestion_jobs j
              set
                status = 'processing',
                locked_at = now(),
                attempts = j.attempts + 1,
                updated_at = now()
              from next_job
              where j.id = next_job.id
              returning
                j.id,
                j.document_id,
                j.user_id,
                j.attempts
            )
            select
              c.id,
              c.document_id,
              c.user_id,
              c.attempts,
              d.storage_path,
              d.filename
            from claimed c
            join public.documents d on d.id = c.document_id
            """
        )
        row = cur.fetchone()
        if not row:
            conn.commit()
            return None

        cur.execute(
            """
            update public.documents
            set status = 'processing', error_message = null, updated_at = now()
            where id = %s
            """,
            (row["document_id"],),
        )
    conn.commit()
    return ClaimedJob(
        id=row["id"],
        document_id=row["document_id"],
        user_id=row["user_id"],
        attempts=row["attempts"],
        storage_path=row["storage_path"],
        filename=row["filename"],
    )


def mark_job_succeeded(
    conn: psycopg.Connection,
    job: ClaimedJob,
    *,
    page_count: int | None = None,
) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """
            update public.ingestion_jobs
            set
              status = 'succeeded',
              locked_at = null,
              last_error = null,
              updated_at = now()
            where id = %s
            """,
            (job.id,),
        )
        cur.execute(
            """
            update public.documents
            set
              status = 'ready',
              page_count = coalesce(%s, page_count),
              error_message = null,
              updated_at = now()
            where id = %s
            """,
            (page_count, job.document_id),
        )
    conn.commit()


def mark_job_retry(
    conn: psycopg.Connection,
    job: ClaimedJob,
    error_message: str,
) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """
            update public.ingestion_jobs
            set
              status = 'queued',
              locked_at = null,
              last_error = %s,
              updated_at = now()
            where id = %s
            """,
            (error_message[:2000], job.id),
        )
        cur.execute(
            """
            update public.documents
            set
              status = 'queued',
              error_message = %s,
              updated_at = now()
            where id = %s
            """,
            (error_message[:2000], job.document_id),
        )
    conn.commit()


def mark_job_failed(
    conn: psycopg.Connection,
    job: ClaimedJob,
    error_message: str,
) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """
            update public.ingestion_jobs
            set
              status = 'failed',
              locked_at = null,
              last_error = %s,
              updated_at = now()
            where id = %s
            """,
            (error_message[:2000], job.id),
        )
        cur.execute(
            """
            update public.documents
            set
              status = 'failed',
              error_message = %s,
              updated_at = now()
            where id = %s
            """,
            (error_message[:2000], job.document_id),
        )
    conn.commit()
