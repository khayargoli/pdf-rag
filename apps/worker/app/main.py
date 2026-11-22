"""FastAPI entrypoint for the PDF RAG ingestion worker."""

from __future__ import annotations

import secrets
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, Header, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware

from app.config import Settings, get_settings
from app.logging_utils import configure_logging, log_event
from app.worker_loop import WorkerLoop

configure_logging()

worker_loop: WorkerLoop | None = None


def _init_sentry(settings: Settings) -> None:
    dsn = (settings.sentry_dsn or "").strip()
    if not dsn:
        return
    try:
        import sentry_sdk
        from sentry_sdk.integrations.fastapi import FastApiIntegration

        sentry_sdk.init(
            dsn=dsn,
            traces_sample_rate=0.1,
            integrations=[FastApiIntegration()],
        )
        log_event("sentry_initialized")
    except Exception as exc:  # noqa: BLE001
        log_event("sentry_init_failed", error=str(exc))


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    global worker_loop
    settings = get_settings()
    _init_sentry(settings)
    worker_loop = WorkerLoop(settings)
    worker_loop.start()
    log_event("app_started")
    try:
        yield
    finally:
        if worker_loop is not None:
            await worker_loop.stop()
            worker_loop = None
        log_event("app_stopped")


app = FastAPI(title="PDF RAG Worker", version="0.1.0", lifespan=lifespan)


def _configure_cors(application: FastAPI) -> None:
    """Attach CORS only when CORS_ALLOW_ORIGINS is set (server-to-server by default)."""
    try:
        settings = get_settings()
    except Exception:  # noqa: BLE001 — allow importing app without full env (tests)
        return

    origins = [
        origin.strip()
        for origin in settings.cors_allow_origins.split(",")
        if origin.strip()
    ]
    if not origins:
        return

    application.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Authorization", "X-Worker-Secret", "Content-Type"],
    )


_configure_cors(app)


@app.get("/health")
def health() -> dict[str, str]:
    """Liveness probe used by Docker and hosting platforms."""
    settings = get_settings()
    return {
        "status": "ok",
        "embedding_model": settings.embedding_model,
        "embedding_dimensions": str(settings.embedding_dimensions),
        "worker_loop": "running" if worker_loop is not None else "stopped",
    }


@app.post("/jobs/wake")
async def wake_jobs(
    request: Request,
    authorization: str | None = Header(default=None),
    x_worker_secret: str | None = Header(default=None, alias="X-Worker-Secret"),
) -> dict[str, str]:
    """Nudge the poll loop to claim work immediately (auth via shared secret)."""
    settings = get_settings()
    _assert_worker_secret(settings, authorization=authorization, x_worker_secret=x_worker_secret)

    if worker_loop is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Worker loop is not running",
        )

    worker_loop.wake()
    log_event("worker_woken", client=request.client.host if request.client else None)
    return {"status": "woken"}


def _assert_worker_secret(
    settings: Settings,
    *,
    authorization: str | None,
    x_worker_secret: str | None,
) -> None:
    provided: str | None = None
    if authorization and authorization.lower().startswith("bearer "):
        provided = authorization[7:].strip()
    elif x_worker_secret:
        provided = x_worker_secret.strip()

    expected = settings.worker_shared_secret
    if not provided or not secrets.compare_digest(provided, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid worker shared secret",
        )
