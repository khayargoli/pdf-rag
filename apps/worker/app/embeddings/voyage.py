"""Voyage AI embedding client with batching and retries."""

from __future__ import annotations

import time
from typing import Literal

import httpx

from app.config import Settings
from app.logging_utils import log_event


class EmbeddingError(RuntimeError):
    pass


class VoyageEmbeddingClient:
    def __init__(self, settings: Settings) -> None:
        if not settings.embedding_api_key.strip():
            raise EmbeddingError("EMBEDDING_API_KEY is required")
        self._api_key = settings.embedding_api_key
        self._model = settings.embedding_model
        self._dimensions = settings.embedding_dimensions
        self._batch_size = settings.embedding_batch_size
        self._max_retries = settings.embedding_max_retries
        self._base_url = settings.embedding_base_url.rstrip("/")

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return self._embed_many(texts, input_type="document")

    def embed_query(self, text: str) -> list[float]:
        vectors = self._embed_many([text], input_type="query")
        return vectors[0]

    def _embed_many(
        self,
        texts: list[str],
        *,
        input_type: Literal["document", "query"],
    ) -> list[list[float]]:
        if not texts:
            return []

        vectors: list[list[float]] = []
        for start in range(0, len(texts), self._batch_size):
            batch = texts[start : start + self._batch_size]
            vectors.extend(self._embed_batch(batch, input_type=input_type))
        return vectors

    def _embed_batch(
        self,
        texts: list[str],
        *,
        input_type: Literal["document", "query"],
    ) -> list[list[float]]:
        payload = {
            "input": texts,
            "model": self._model,
            "input_type": input_type,
            "output_dimension": self._dimensions,
        }
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        url = f"{self._base_url}/embeddings"

        last_error: Exception | None = None
        for attempt in range(1, self._max_retries + 1):
            try:
                with httpx.Client(timeout=60.0) as client:
                    response = client.post(url, headers=headers, json=payload)

                if response.status_code == 429 or response.status_code >= 500:
                    retry_after = response.headers.get("retry-after")
                    wait_s = float(retry_after) if retry_after else None
                    raise EmbeddingError(
                        f"Voyage transient error {response.status_code}: {response.text[:200]}"
                        + (f" retry_after={wait_s}" if wait_s else "")
                    )
                if response.status_code >= 400:
                    raise EmbeddingError(
                        f"Voyage error {response.status_code}: {response.text[:300]}"
                    )

                body = response.json()
                data = body.get("data") or []
                # Voyage returns objects with embedding + index; sort by index.
                data_sorted = sorted(data, key=lambda item: int(item.get("index", 0)))
                vectors = [list(map(float, item["embedding"])) for item in data_sorted]
                if len(vectors) != len(texts):
                    raise EmbeddingError(
                        f"Expected {len(texts)} embeddings, got {len(vectors)}"
                    )
                for vector in vectors:
                    if len(vector) != self._dimensions:
                        raise EmbeddingError(
                            f"Expected dim {self._dimensions}, got {len(vector)}"
                        )
                return vectors
            except (httpx.HTTPError, EmbeddingError, KeyError, TypeError, ValueError) as exc:
                last_error = exc
                if attempt >= self._max_retries:
                    break
                # Free-tier Voyage is ~3 RPM; prefer longer waits on 429.
                if "429" in str(exc):
                    backoff = max(25.0, 2 ** (attempt - 1) * 5)
                else:
                    backoff = float(2 ** (attempt - 1))
                log_event(
                    "embedding_retry",
                    attempt=attempt,
                    backoff_seconds=backoff,
                    error=str(exc),
                )
                time.sleep(backoff)

        raise EmbeddingError(f"Embedding failed after retries: {last_error}")
