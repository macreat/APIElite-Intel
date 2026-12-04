"""Magic-byte file typing, page counting and the page-range parser."""

import io
import logging
import zipfile

from pypdf import PdfReader

from ...errors import ApiError

logger = logging.getLogger("commerce.printing.pages")

MAX_UPLOAD_BYTES = 25 * 1024 * 1024
# The PDF spec lets the header start anywhere in the first 1024 bytes; some scanners and phone
# apps write a few bytes before it.
PDF_HEADER_WINDOW = 1024


def detect_kind(data: bytes) -> str | None:
    if b"%PDF-" in data[:PDF_HEADER_WINDOW]:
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


def count_pdf_pages(data: bytes) -> int | None:
    """Pages of a PDF, or None when it cannot be read (damaged, or locked with a password).

    An unreadable PDF is still accepted: the staff open it at the counter and confirm the price,
    the same as a Word file. Refusing it would leave the customer with no way to print.
    """
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted and not reader.decrypt(""):
            return None
        pages = len(reader.pages)
    except Exception:  # pypdf raises many types for malformed files
        logger.info("could not count the pages of an uploaded PDF", exc_info=True)
        return None
    return pages or None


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
