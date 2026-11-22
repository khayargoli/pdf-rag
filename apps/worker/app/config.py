"""Environment configuration validated with Pydantic Settings."""

from functools import lru_cache

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Worker settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = Field(alias="DATABASE_URL")
    supabase_url: str = Field(alias="SUPABASE_URL")
    supabase_service_role_key: str = Field(alias="SUPABASE_SERVICE_ROLE_KEY")
    storage_bucket: str = Field(default="documents", alias="STORAGE_BUCKET")

    embedding_api_key: str = Field(alias="EMBEDDING_API_KEY")
    embedding_model: str = Field(default="voyage-4", alias="EMBEDDING_MODEL")
    embedding_dimensions: int = Field(default=1024, alias="EMBEDDING_DIMENSIONS")
    embedding_base_url: str = Field(
        default="https://api.voyageai.com/v1", alias="EMBEDDING_BASE_URL"
    )
    embedding_batch_size: int = Field(default=64, alias="EMBEDDING_BATCH_SIZE")
    embedding_max_retries: int = Field(default=5, alias="EMBEDDING_MAX_RETRIES")

    worker_shared_secret: str = Field(alias="WORKER_SHARED_SECRET")

    # Comma-separated origins allowed to call worker HTTP endpoints (wake).
    # Empty = deny browser origins (server-to-server only). Health stays open.
    cors_allow_origins: str = Field(default="", alias="CORS_ALLOW_ORIGINS")
    sentry_dsn: str | None = Field(default=None, alias="SENTRY_DSN")

    max_pdf_mb: int = Field(default=50, alias="MAX_PDF_MB")
    max_pdf_pages: int = Field(default=500, alias="MAX_PDF_PAGES")
    min_chars_per_page: int = Field(default=40, alias="MIN_CHARS_PER_PAGE")
    chunk_target_tokens: int = Field(default=500, alias="CHUNK_TARGET_TOKENS")
    chunk_overlap_tokens: int = Field(default=60, alias="CHUNK_OVERLAP_TOKENS")
    poll_interval_seconds: float = Field(default=2.0, alias="POLL_INTERVAL_SECONDS")

    max_job_attempts: int = Field(default=3, alias="MAX_JOB_ATTEMPTS")
    stale_job_seconds: int = Field(default=600, alias="STALE_JOB_SECONDS")
    retry_backoff_base_seconds: float = Field(
        default=2.0, alias="RETRY_BACKOFF_BASE_SECONDS"
    )

    @field_validator(
        "database_url",
        "supabase_url",
        "supabase_service_role_key",
        "worker_shared_secret",
        "embedding_api_key",
        mode="before",
    )
    @classmethod
    def require_non_empty(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            raise ValueError("must not be empty")
        return value


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
