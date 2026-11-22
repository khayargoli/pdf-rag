"""Background poll loop: recover stale jobs, claim one, process, sleep/wake."""

from __future__ import annotations

import asyncio

from app.config import Settings
from app.db import ClaimedJob, claim_job, connect, recover_stale_jobs
from app.jobs import process_job
from app.logging_utils import log_event


class WorkerLoop:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._wake = asyncio.Event()
        self._stop = asyncio.Event()
        self._task: asyncio.Task[None] | None = None

    def wake(self) -> None:
        self._wake.set()

    def start(self) -> None:
        if self._task is None or self._task.done():
            self._stop.clear()
            self._task = asyncio.create_task(self._run(), name="ingestion-worker-loop")
            log_event("worker_loop_started", poll_interval=self.settings.poll_interval_seconds)

    async def stop(self) -> None:
        self._stop.set()
        self._wake.set()
        if self._task is not None:
            await self._task
            self._task = None
        log_event("worker_loop_stopped")

    async def _run(self) -> None:
        while not self._stop.is_set():
            try:
                await self._tick()
            except Exception as exc:  # noqa: BLE001 — keep loop alive
                log_event("worker_loop_error", error=f"{type(exc).__name__}: {exc}")

            if self._stop.is_set():
                break

            self._wake.clear()
            try:
                await asyncio.wait_for(
                    self._wake.wait(),
                    timeout=self.settings.poll_interval_seconds,
                )
            except TimeoutError:
                pass

    async def _tick(self) -> None:
        def _sync_tick() -> ClaimedJob | None:
            with connect(self.settings) as conn:
                recovered = recover_stale_jobs(conn, self.settings.stale_job_seconds)
                if recovered:
                    log_event(
                        "stale_jobs_recovered",
                        count=len(recovered),
                        job_ids=[str(j) for j in recovered],
                    )
                return claim_job(conn)

        job = await asyncio.to_thread(_sync_tick)
        if job is None:
            return

        log_event(
            "job_claimed",
            job_id=str(job.id),
            document_id=str(job.document_id),
            attempts=job.attempts,
        )
        await process_job(self.settings, job)
