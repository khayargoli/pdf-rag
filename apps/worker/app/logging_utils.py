"""Structured logging helpers (no document text or secrets)."""

from __future__ import annotations

import json
import logging
import sys
from typing import Any


def configure_logging() -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(logging.Formatter("%(message)s"))
    root = logging.getLogger()
    root.handlers.clear()
    root.addHandler(handler)
    root.setLevel(logging.INFO)
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)


def log_event(event: str, **fields: Any) -> None:
    payload = {"event": event, **fields}
    logging.getLogger("worker").info(json.dumps(payload, default=str))
