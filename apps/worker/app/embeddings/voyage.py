"""Voyage AI embeddings via LangChain, with dimension checks and retries."""

from __future__ import annotations

import time

from langchain_voyageai import VoyageAIEmbeddings

from app.config import Settings
from app.logging_utils import log_event


class EmbeddingError(RuntimeError):
    pass


class VoyageEmbeddingClient:
    """Thin wrapper around LangChain ``VoyageAIEmbeddings`` for the ingest path."""

    def __init__(self, settings: Settings) -> None:
        if not settings.embedding_api_key.strip():
            raise EmbeddingError("EMBEDDING_API_KEY is required")
        self._dimensions = settings.embedding_dimensions
        self._max_retries = settings.embedding_max_retries
        self._embeddings = VoyageAIEmbeddings(
            model=settings.embedding_model,
            voyage_api_key=settings.embedding_api_key,
            output_dimension=settings.embedding_dimensions,
            batch_size=settings.embedding_batch_size,
            base_url=_normalize_base_url(settings.embedding_base_url),
        )

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        vectors = self._with_retries(lambda: self._embeddings.embed_documents(texts))
        self._validate(vectors, expected_count=len(texts))
        return vectors

    def embed_query(self, text: str) -> list[float]:
        vectors = self._with_retries(lambda: [self._embeddings.embed_query(text)])
        self._validate(vectors, expected_count=1)
        return vectors[0]

    def _with_retries(self, fn) -> list[list[float]]:
        last_error: Exception | None = None
        for attempt in range(1, self._max_retries + 1):
            try:
                return fn()
            except Exception as exc:  # noqa: BLE001 — boundary: map provider errors
                last_error = exc
                if attempt >= self._max_retries:
                    break
                message = str(exc)
                if "429" in message or "rate" in message.lower():
                    backoff = max(25.0, 2 ** (attempt - 1) * 5)
                else:
                    backoff = float(2 ** (attempt - 1))
                log_event(
                    "embedding_retry",
                    attempt=attempt,
                    backoff_seconds=backoff,
                    error=message,
                )
                time.sleep(backoff)
        raise EmbeddingError(f"Embedding failed after retries: {last_error}")

    def _validate(self, vectors: list[list[float]], *, expected_count: int) -> None:
        if len(vectors) != expected_count:
            raise EmbeddingError(
                f"Expected {expected_count} embeddings, got {len(vectors)}"
            )
        for vector in vectors:
            if len(vector) != self._dimensions:
                raise EmbeddingError(
                    f"Expected dim {self._dimensions}, got {len(vector)}"
                )


def _normalize_base_url(base_url: str) -> str | None:
    """Pass through custom Voyage endpoints; omit the public default."""
    cleaned = base_url.strip().rstrip("/")
    if not cleaned or cleaned == "https://api.voyageai.com/v1":
        return None
    return cleaned
