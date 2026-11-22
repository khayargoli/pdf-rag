"""Table extraction helpers using PyMuPDF find_tables."""

from __future__ import annotations

from dataclasses import dataclass

import pymupdf


@dataclass(frozen=True)
class ExtractedTable:
    bbox: tuple[float, float, float, float]
    markdown: str


def extract_tables(page: pymupdf.Page) -> list[ExtractedTable]:
    results: list[ExtractedTable] = []
    try:
        finder = page.find_tables()
    except Exception:  # noqa: BLE001 — table finder can fail on odd pages
        return results

    tables = getattr(finder, "tables", None) or []
    for table in tables:
        if table.row_count < 2 or table.col_count < 1:
            continue
        try:
            md = table.to_markdown()
        except Exception:  # noqa: BLE001
            md = _rows_to_markdown(table.extract())
        if not md or not md.strip():
            continue
        bbox = tuple(float(x) for x in table.bbox)
        results.append(ExtractedTable(bbox=bbox, markdown=md.strip()))  # type: ignore[arg-type]

    results.sort(key=lambda t: (t.bbox[1], t.bbox[0]))
    return results


def rects_overlap(
    a: tuple[float, float, float, float],
    b: tuple[float, float, float, float],
    *,
    iou_threshold: float = 0.15,
) -> bool:
    ax0, ay0, ax1, ay1 = a
    bx0, by0, bx1, by1 = b
    ix0, iy0 = max(ax0, bx0), max(ay0, by0)
    ix1, iy1 = min(ax1, bx1), min(ay1, by1)
    if ix1 <= ix0 or iy1 <= iy0:
        return False
    inter = (ix1 - ix0) * (iy1 - iy0)
    area_a = max(0.0, ax1 - ax0) * max(0.0, ay1 - ay0)
    if area_a <= 0:
        return False
    return (inter / area_a) >= iou_threshold


def _rows_to_markdown(rows: list[list[str | None]] | None) -> str:
    if not rows:
        return ""
    cleaned: list[list[str]] = []
    for row in rows:
        cleaned.append([(cell or "").strip().replace("\n", " ") for cell in row])
    if not cleaned:
        return ""
    header = cleaned[0]
    lines = [
        "| " + " | ".join(header) + " |",
        "| " + " | ".join("---" for _ in header) + " |",
    ]
    for row in cleaned[1:]:
        # Pad/truncate to header width
        padded = (row + [""] * len(header))[: len(header)]
        lines.append("| " + " | ".join(padded) + " |")
    return "\n".join(lines)
