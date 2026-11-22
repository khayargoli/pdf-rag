from app.parse.normalize import normalize_preserve_newlines, normalize_text


def test_normalize_joins_hyphenated_line_breaks() -> None:
    assert normalize_text("inter-\nesting result") == "interesting result"


def test_normalize_collapses_whitespace_and_strips_controls() -> None:
    assert normalize_text("hello\x00   world\n\n") == "hello world"


def test_normalize_preserve_newlines_keeps_structure() -> None:
    text = normalize_preserve_newlines("A\n\n\nB-\nC")
    assert text == "A\n\nBC"
