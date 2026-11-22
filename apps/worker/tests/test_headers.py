from app.parse.headers import detect_repeating_lines, filter_repeating_lines


def test_detect_repeating_headers_and_page_numbers() -> None:
    pages = [
        ["Acme Corp", "Intro text", "more", "Page 1"],
        ["Acme Corp", "Body here", "other", "Page 2"],
        ["Acme Corp", "Closing", "notes", "Page 3"],
    ]
    repeating = detect_repeating_lines(pages, min_pages=3, min_fraction=0.5)
    assert "acme corp" in repeating
    assert {"page 1", "page 2", "page 3"} <= repeating


def test_filter_repeating_lines() -> None:
    filtered = filter_repeating_lines(
        ["Acme Corp", "Unique paragraph", "Page 1"],
        {"acme corp", "page 1"},
    )
    assert filtered == ["Unique paragraph"]
