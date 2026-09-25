"""Magic-byte file typing, PDF page counting and the page-range parser."""

import io
import zipfile

from pypdf import PdfReader

from ...errors import ApiError

MAX_UPLOAD_BYTES = 25 * 1024 * 1024


def detect_kind(data: bytes) -> str | None:
    if data.startswith(b"%PDF"):
        return "pdf"
    if data.startswith(b"\x89PNG"):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data.startswith(b"PK\x03\x04"):
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                if "word/document.xml" in archive.namelist():
                    return "docx"
        except zipfile.BadZipFile:
            return None
    return None


def count_pdf_pages(data: bytes) -> int:
    reader = PdfReader(io.BytesIO(data))
    return len(reader.pages)


def parse_page_range(range_str: str | None, total_pages: int | None) -> list[int]:
    """Parse "1-3,5"; empty means all pages. Raises 422 field page_range if out of range."""
    if not range_str or not range_str.strip():
        if total_pages is None:
            return []
        return list(range(1, total_pages + 1))

    pages: set[int] = set()
    for chunk in range_str.split(","):
        chunk = chunk.strip()
        if not chunk:
            continue
        if "-" in chunk:
            start_s, _, end_s = chunk.partition("-")
            try:
                start, end = int(start_s), int(end_s)
            except ValueError:
                raise ApiError(
                    "invalid_page_range", 422, f"Invalid page range '{chunk}'.", "page_range"
                ) from None
            if start < 1 or end < start:
                raise ApiError(
                    "invalid_page_range", 422, f"Invalid page range '{chunk}'.", "page_range"
                )
            pages.update(range(start, end + 1))
        else:
            try:
                pages.add(int(chunk))
            except ValueError:
                raise ApiError(
                    "invalid_page_range", 422, f"Invalid page '{chunk}'.", "page_range"
                ) from None

    if not pages:
        raise ApiError("invalid_page_range", 422, "Empty page range.", "page_range")

    if total_pages is not None and (min(pages) < 1 or max(pages) > total_pages):
        raise ApiError(
            "invalid_page_range",
            422,
            f"Page range exceeds the {total_pages}-page document.",
            "page_range",
        )

    return sorted(pages)


def count_printed_pages(range_str: str | None, total_pages: int | None) -> int | None:
    """None means the document has an unknown page count (estimated pricing)."""
    if total_pages is None:
        return None
    return len(parse_page_range(range_str, total_pages))
