"""PDF parse errors with user-facing messages."""


class PdfParseError(Exception):
    """Base class for parse failures that should surface to the UI."""


class PdfEncryptedError(PdfParseError):
    def __init__(self) -> None:
        super().__init__("PDF is encrypted or password-protected and cannot be processed")


class PdfCorruptError(PdfParseError):
    def __init__(self, detail: str = "") -> None:
        message = "PDF is corrupt or unreadable"
        if detail:
            message = f"{message}: {detail}"
        super().__init__(message)


class PdfTooManyPagesError(PdfParseError):
    def __init__(self, page_count: int, max_pages: int) -> None:
        super().__init__(
            f"PDF has {page_count} pages, which exceeds the limit of {max_pages}"
        )
