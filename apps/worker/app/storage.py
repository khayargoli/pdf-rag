"""Download PDFs from private Supabase Storage into temp files."""

from __future__ import annotations

import tempfile
from pathlib import Path
from urllib.parse import quote

import httpx

from app.config import Settings


class StorageDownloadError(RuntimeError):
    pass


def download_pdf_to_temp(settings: Settings, storage_path: str) -> Path:
    """
    Download a private storage object to a temp file.

    Caller must delete the returned path (use try/finally).
    """
    base = settings.supabase_url.rstrip("/")
    # Encode each path segment but keep slashes as path separators.
    encoded = "/".join(quote(segment, safe="") for segment in storage_path.split("/"))
    url = f"{base}/storage/v1/object/{settings.storage_bucket}/{encoded}"

    headers = {
        "Authorization": f"Bearer {settings.supabase_service_role_key}",
        "apikey": settings.supabase_service_role_key,
    }

    tmp = tempfile.NamedTemporaryFile(prefix="pdf-rag-", suffix=".pdf", delete=False)
    tmp_path = Path(tmp.name)
    tmp.close()

    try:
        with httpx.Client(timeout=120.0) as client:
            with client.stream("GET", url, headers=headers) as response:
                if response.status_code != 200:
                    body = response.read().decode("utf-8", errors="replace")[:300]
                    raise StorageDownloadError(
                        f"Storage download failed ({response.status_code}): {body}"
                    )

                max_bytes = settings.max_pdf_mb * 1024 * 1024
                written = 0
                with tmp_path.open("wb") as out:
                    for chunk in response.iter_bytes():
                        written += len(chunk)
                        if written > max_bytes:
                            raise StorageDownloadError(
                                f"Downloaded file exceeds MAX_PDF_MB ({settings.max_pdf_mb})"
                            )
                        out.write(chunk)

        if tmp_path.stat().st_size == 0:
            raise StorageDownloadError("Downloaded file is empty")

        return tmp_path
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise
