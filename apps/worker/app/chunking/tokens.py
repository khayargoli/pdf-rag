"""Lightweight token estimation for chunk sizing (no external tokenizer)."""

from __future__ import annotations

import re

_TOKEN_RE = re.compile(r"\S+")


def estimate_tokens(text: str) -> int:
    """Approximate token count for chunk budgets (whitespace / punctuation aware)."""
    if not text or not text.strip():
        return 0
    return max(1, len(_TOKEN_RE.findall(text)))


def take_overlap_text(text: str, overlap_tokens: int) -> str:
    """Return a suffix of `text` of about `overlap_tokens` tokens."""
    if overlap_tokens <= 0 or not text:
        return ""
    tokens = _TOKEN_RE.findall(text)
    if len(tokens) <= overlap_tokens:
        return text.strip()
    # Reconstruct approximately from the original by joining last N tokens.
    return " ".join(tokens[-overlap_tokens:]).strip()
