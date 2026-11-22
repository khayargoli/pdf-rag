"""Embedding provider interface."""

from __future__ import annotations

from typing import Protocol


class EmbeddingClient(Protocol):
    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        """Embed document/chunk texts. Returns one vector per input."""

    def embed_query(self, text: str) -> list[float]:
        """Embed a single query string."""
