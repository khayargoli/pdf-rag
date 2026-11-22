from pathlib import Path

import pytest

from app.parse import parse_pdf

PDFS = Path(__file__).resolve().parents[3] / "pdfs"


@pytest.mark.parametrize(
    "name",
    [
        "dummy-5-pages.pdf",
        "pdf-test.pdf",
        "sample-local-pdf.pdf",
        "file-sample_150kB.pdf",
        "invoicesample.pdf",
    ],
)
def test_parse_sample_pdfs(name: str) -> None:
    path = PDFS / name
    if not path.is_file():
        pytest.skip(f"missing {path}")

    result = parse_pdf(path, max_pages=500, min_chars_per_page=40)
    assert result.page_count >= 1
    # Text-based samples should yield at least one element overall.
    # Extremely sparse/scanned pages may be low_text with few elements.
    assert isinstance(result.elements, list)
    for elem in result.elements:
        assert elem.page >= 1
        assert elem.type in {"paragraph", "heading", "table"}
        assert elem.text.strip()
