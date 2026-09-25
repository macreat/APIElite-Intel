"""Colombian mobile phone normalization and validation, shared across modules."""

import re

from .errors import ApiError

_STRIP_RE = re.compile(r"[\s\-]")


def normalize_phone(raw: str, field: str = "phone") -> str:
    """Strip spaces/dashes and an optional +57 prefix; require 10 digits starting with 3."""
    cleaned = _STRIP_RE.sub("", raw or "")
    if cleaned.startswith("+57"):
        cleaned = cleaned[3:]
    elif cleaned.startswith("57") and len(cleaned) == 12:
        cleaned = cleaned[2:]
    if not re.fullmatch(r"3\d{9}", cleaned):
        raise ApiError("invalid_phone", 422, "Phone must be a 10-digit Colombian mobile.", field)
    return cleaned
