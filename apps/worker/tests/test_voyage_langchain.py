"""LangChain Voyage embedding client wrapper (no live API calls)."""

from __future__ import annotations

import pytest

from app.embeddings.voyage import EmbeddingError, VoyageEmbeddingClient, _normalize_base_url


def test_normalize_base_url_omits_public_default() -> None:
    assert _normalize_base_url("https://api.voyageai.com/v1") is None
    assert _normalize_base_url("https://api.voyageai.com/v1/") is None
    assert _normalize_base_url("https://custom.voyage.example/v1") == (
        "https://custom.voyage.example/v1"
    )


def test_missing_api_key_raises(monkeypatch: pytest.MonkeyPatch) -> None:
    class FakeSettings:
        embedding_api_key = "   "
        embedding_model = "voyage-4"
        embedding_dimensions = 1024
        embedding_batch_size = 64
        embedding_max_retries = 2
        embedding_base_url = "https://api.voyageai.com/v1"

    with pytest.raises(EmbeddingError, match="EMBEDDING_API_KEY"):
        VoyageEmbeddingClient(FakeSettings())  # type: ignore[arg-type]
