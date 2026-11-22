"""Detect repeated headers, footers, and page-number lines."""

from __future__ import annotations

import re
from collections import Counter

_PAGE_NUM = re.compile(
    r"^(?:page\s*)?\d+(?:\s*/\s*\d+)?$"
    r"|^(?:page\s+)\d+(?:\s+of\s+\d+)?$"
    r"|^\d+\s+of\s+\d+$"
    r"|^-\s*\d+\s*-$",
    re.IGNORECASE,
)


def detect_repeating_lines(
    page_lines: list[list[str]],
    *,
    min_pages: int = 3,
    min_fraction: float = 0.5,
) -> set[str]:
    """
    Return normalized line texts that appear on enough pages to be headers/footers.

    Only considers the first two and last two lines of each page.
    Page-number-like edge lines are stripped when they appear on enough pages
    that also have other body content (so a page that is only "Page 1 of 5" is kept).
    """
    if len(page_lines) < min_pages:
        return set()

    candidates: list[str] = []
    page_num_texts: set[str] = set()
    pages_with_page_num_and_body = 0

    for lines in page_lines:
        edge = _edge_lines(lines)
        candidates.extend(edge)
        norms = [_norm_line(line) for line in lines if _norm_line(line)]
        page_nums = [n for n in norms if _PAGE_NUM.match(n)]
        body = [n for n in norms if not _PAGE_NUM.match(n)]
        if page_nums and body:
            pages_with_page_num_and_body += 1
            # Only strip page-num lines that sit on the edge.
            for line in edge:
                if _PAGE_NUM.match(line):
                    page_num_texts.add(line)

    threshold = max(min_pages, int(len(page_lines) * min_fraction))
    repeating: set[str] = set()

    if candidates:
        counts = Counter(candidates)
        repeating = {line for line, count in counts.items() if count >= threshold}

    if pages_with_page_num_and_body >= threshold:
        repeating |= page_num_texts

    return repeating


def filter_repeating_lines(lines: list[str], repeating: set[str]) -> list[str]:
    filtered = [line for line in lines if _norm_line(line) not in repeating]
    # Never wipe a page that only contained "header-like" content.
    if not filtered and lines:
        return lines
    return filtered


def _edge_lines(lines: list[str], edge: int = 2) -> list[str]:
    if not lines:
        return []
    head = lines[:edge]
    tail = lines[-edge:] if len(lines) > edge else []
    return [_norm_line(line) for line in head + tail if _norm_line(line)]


def _norm_line(line: str) -> str:
    return " ".join(line.split()).strip().lower()
