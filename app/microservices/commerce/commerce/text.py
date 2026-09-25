"""Accent-insensitive text normalization, shared by catalog search."""

ACCENTS = str.maketrans("áéíóúüñÁÉÍÓÚÜÑ", "aeiouunAEIOUUN")


def normalize(value: str | None) -> str:
    return (value or "").translate(ACCENTS).lower()


def slugify(value: str) -> str:
    cleaned = normalize(value)
    return "-".join("".join(c if c.isalnum() else " " for c in cleaned).split())
