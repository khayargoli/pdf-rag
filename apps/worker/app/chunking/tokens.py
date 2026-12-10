"""Lightweight token estimation for chunk sizing (no external tokenizer)."""

from __future__ import annotations

import re

_TOKEN_RE = re.compile(r"\S+")


def estimate_tokens(text: str) -> int:
    """Approximate token count for chunk budgets (whitespace / punctuation aware)."""
    if not text or not text.strip():
        return 0
    return max(1, len(_TOKEN_RE.findall(text)))
