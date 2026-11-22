"""CLI: python -m app.debug_parse path/to.pdf [more.pdf ...]"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

from app.parse import PdfParseError, parse_pdf


def main(argv: list[str] | None = None) -> int:
    load_dotenv()
    parser = argparse.ArgumentParser(
        description="Parse PDF(s) and print structured elements for manual inspection.",
    )
    parser.add_argument("paths", nargs="+", type=Path, help="PDF file path(s)")
    parser.add_argument(
        "--json",
        action="store_true",
        help="Emit JSON instead of a human-readable dump",
    )
    parser.add_argument(
        "--max-pages",
        type=int,
        default=int(os.getenv("MAX_PDF_PAGES", "500")),
        help="Reject PDFs with more pages than this",
    )
    parser.add_argument(
        "--min-chars",
        type=int,
        default=int(os.getenv("MIN_CHARS_PER_PAGE", "40")),
        help="Pages below this char count are flagged low_text (OCR not run)",
    )
    args = parser.parse_args(argv)

    exit_code = 0

    for path in args.paths:
        if not path.is_file():
            print(f"ERROR: file not found: {path}", file=sys.stderr)
            exit_code = 1
            continue

        print(f"\n===== {path} =====")
        try:
            result = parse_pdf(
                path,
                max_pages=args.max_pages,
                min_chars_per_page=args.min_chars,
            )
        except PdfParseError as exc:
            print(f"PARSE ERROR: {exc}", file=sys.stderr)
            exit_code = 1
            continue
        except Exception as exc:  # noqa: BLE001
            print(f"UNEXPECTED ERROR: {type(exc).__name__}: {exc}", file=sys.stderr)
            exit_code = 1
            continue

        if args.json:
            payload = {
                "path": str(path),
                "page_count": result.page_count,
                "low_text_pages": result.low_text_pages,
                "pages": [
                    {
                        "page": p.page,
                        "extraction_method": p.extraction_method,
                        "char_count": p.char_count,
                    }
                    for p in result.pages
                ],
                "elements": [
                    {"page": e.page, "type": e.type, "text": e.text} for e in result.elements
                ],
            }
            print(json.dumps(payload, ensure_ascii=False, indent=2))
            continue

        print(f"pages: {result.page_count}")
        print(f"elements: {len(result.elements)}")
        if result.low_text_pages:
            print(f"low_text_pages (OCR skipped): {result.low_text_pages}")
        for page in result.pages:
            print(
                f"  page {page.page}: method={page.extraction_method} chars={page.char_count}"
            )
        print("--- elements ---")
        for elem in result.elements:
            preview = elem.text if len(elem.text) <= 500 else elem.text[:500] + "…"
            print(f"[{elem.page}|{elem.type}] {preview}")
            print()

    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
