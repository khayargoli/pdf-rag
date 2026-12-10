from app.chunking import chunk_elements
from app.parse.models import ParsedElement


def test_never_splits_small_table() -> None:
    elements = [
        ParsedElement(page=1, type="heading", text="Costs"),
        ParsedElement(
            page=1,
            type="table",
            text="| A | B |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |",
        ),
        ParsedElement(page=1, type="paragraph", text="After table."),
    ]
    chunks = chunk_elements(elements, target_tokens=50, overlap_tokens=5)
    table_chunks = [c for c in chunks if c.metadata.get("kind") == "table"]
    assert len(table_chunks) == 1
    assert "| A | B |" in table_chunks[0].content
    assert table_chunks[0].page_start == 1


def test_large_table_splits_by_rows_with_header_repeated() -> None:
    header = "| Col | Value |"
    sep = "| --- | --- |"
    rows = [f"| r{i} | {i} |" for i in range(40)]
    table = "\n".join([header, sep, *rows])
    elements = [ParsedElement(page=2, type="table", text=table)]
    chunks = chunk_elements(elements, target_tokens=20, overlap_tokens=0, max_table_tokens=40)
    assert len(chunks) >= 2
    for chunk in chunks:
        assert chunk.metadata.get("kind") == "table"
        assert chunk.content.startswith(header)
        assert chunk.page_start == 2 and chunk.page_end == 2


def test_overlap_and_section_title() -> None:
    elements = [
        ParsedElement(page=1, type="heading", text="Intro"),
        ParsedElement(page=1, type="paragraph", text=" ".join(f"w{i}" for i in range(30))),
        ParsedElement(page=2, type="paragraph", text=" ".join(f"x{i}" for i in range(30))),
    ]
    chunks = chunk_elements(elements, target_tokens=25, overlap_tokens=5)
    assert len(chunks) >= 2
    assert all(c.section_title == "Intro" for c in chunks)
    assert all(
        c.metadata.get("splitter") == "langchain.RecursiveCharacterTextSplitter"
        for c in chunks
        if c.metadata.get("kind") == "text"
    )
    # LangChain overlap should share tokens across adjacent text chunks.
    first_tokens = set(chunks[0].content.split())
    second_tokens = set(chunks[1].content.split())
    assert first_tokens & second_tokens
    assert chunks[0].page_start == 1
    assert chunks[-1].page_end == 2


def test_page_ranges_span_multiple_paragraphs() -> None:
    elements = [
        ParsedElement(page=3, type="paragraph", text="Alpha beta gamma."),
        ParsedElement(page=4, type="paragraph", text="Delta epsilon zeta."),
    ]
    chunks = chunk_elements(elements, target_tokens=500, overlap_tokens=0)
    assert len(chunks) == 1
    assert chunks[0].page_start == 3
    assert chunks[0].page_end == 4


def test_uses_langchain_splitter_metadata() -> None:
    elements = [
        ParsedElement(page=1, type="paragraph", text=" ".join(f"t{i}" for i in range(80))),
    ]
    chunks = chunk_elements(elements, target_tokens=20, overlap_tokens=2)
    assert len(chunks) >= 2
    assert chunks[0].metadata.get("splitter") == "langchain.RecursiveCharacterTextSplitter"
