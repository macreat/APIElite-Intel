"""Editable site content: the "Conócenos" section (a short video of the shop and the photo of
the person who attends), stored as settings plus files in the media directory."""

import json
from datetime import UTC, datetime
from pathlib import Path

from pydantic import BaseModel, Field
from sqlalchemy import String, Text, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from ...config import settings
from ...db import Base, UTCDateTime
from ...errors import ApiError
from ..notify.models import OutboundMessage


class SiteSetting(Base):
    __tablename__ = "site_settings"

    key: Mapped[str] = mapped_column(String(60), primary_key=True)
    value: Mapped[str] = mapped_column(Text, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=lambda: datetime.now(UTC))


class AboutUpdate(BaseModel):
    employee_name: str | None = Field(default=None, max_length=80)
    employee_role: str | None = Field(default=None, max_length=80)
    # What the person who attends says to the customer, in the first person (/conocenos).
    employee_message: str | None = Field(default=None, max_length=600)
    intro: str | None = Field(default=None, max_length=600)


ABOUT_KEY = "about"
MEDIA_SLOTS = {
    # slot: (max bytes, accepted kinds)
    "video": (60 * 1024 * 1024, ("mp4", "webm")),
    "photo": (8 * 1024 * 1024, ("jpg", "png", "webp")),
    # The store's payment QR (Nequi or bank), shown with the transfer instructions.
    "qr": (2 * 1024 * 1024, ("jpg", "png", "webp")),
}
CONTENT_TYPES = {
    "mp4": "video/mp4",
    "webm": "video/webm",
    "jpg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
}
DEFAULT_ABOUT = {
    "employee_name": "Nidia Gómez",
    "employee_role": "Te atiende en el mostrador",
    "employee_message": (
        "¡Hola! Soy Nidia y me da mucho gusto atenderte. Si no sabes cómo imprimir un documento, "
        "qué recarga te conviene o cómo pagar una factura, pregúntame con confianza: te explico "
        "con calma y te acompaño hasta que quede listo. Aquí te recibimos como en casa."
    ),
    "intro": (
        "Somos una papelería y centro de servicios en La Aurora, Pasto. Imprimimos, recargamos, "
        "pagamos tus facturas y tenemos lo que necesitas para el colegio, la oficina y tu celular."
    ),
    "video": None,
    "photo": None,
}


def detect_media(data: bytes) -> str | None:
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[4:8] == b"ftyp":
        return "mp4"
    if data[:4] == b"\x1a\x45\xdf\xa3":
        return "webm"
    return None


async def _get(session: AsyncSession, key: str, default: dict) -> dict:
    row = await session.get(SiteSetting, key)
    if row is None:
        return dict(default)
    return {**default, **json.loads(row.value)}


async def _put(session: AsyncSession, key: str, value: dict) -> None:
    row = await session.get(SiteSetting, key)
    if row is None:
        row = SiteSetting(key=key, value="{}")
    row.value = json.dumps(value, ensure_ascii=False)
    row.updated_at = datetime.now(UTC)
    session.add(row)
    await session.commit()


def _media_url(entry: dict | None) -> str | None:
    if not entry:
        return None
    return f"/api/v1/store/media/{entry['file']}?v={entry['version']}"


async def about(session: AsyncSession) -> dict:
    data = await _get(session, ABOUT_KEY, DEFAULT_ABOUT)
    return {
        "employee_name": data.get("employee_name"),
        "employee_role": data.get("employee_role"),
        "employee_message": data.get("employee_message"),
        "intro": data.get("intro"),
        "video_url": _media_url(data.get("video")),
        "photo_url": _media_url(data.get("photo")),
    }


async def update_about(session: AsyncSession, body: AboutUpdate) -> dict:
    data = await _get(session, ABOUT_KEY, DEFAULT_ABOUT)
    for field, value in body.model_dump(exclude_unset=True).items():
        data[field] = (value or "").strip() or None
    await _put(session, ABOUT_KEY, data)
    return await about(session)


async def save_media(session: AsyncSession, slot: str, data: bytes) -> dict:
    if slot not in MEDIA_SLOTS:
        raise ApiError("not_found", 404, "Unknown media slot.")
    max_bytes, kinds = MEDIA_SLOTS[slot]
    if len(data) > max_bytes:
        raise ApiError("file_too_large", 413, f"El archivo supera {max_bytes // 1024 // 1024} MB.")
    kind = detect_media(data)
    if kind not in kinds:
        raise ApiError("unsupported_media_type", 415, f"Formatos aceptados: {', '.join(kinds)}.")
    folder = Path(settings.media_dir)
    folder.mkdir(parents=True, exist_ok=True)
    meta = await _get(session, ABOUT_KEY, DEFAULT_ABOUT)
    previous = meta.get(slot)
    name = f"{slot}.{kind}"
    (folder / name).write_bytes(data)
    if previous and previous.get("file") != name:
        (folder / previous["file"]).unlink(missing_ok=True)
    meta[slot] = {"file": name, "version": int(datetime.now(UTC).timestamp())}
    await _put(session, ABOUT_KEY, meta)
    return await about(session)


async def delete_media(session: AsyncSession, slot: str) -> dict:
    if slot not in MEDIA_SLOTS:
        raise ApiError("not_found", 404, "Unknown media slot.")
    meta = await _get(session, ABOUT_KEY, DEFAULT_ABOUT)
    entry = meta.get(slot)
    if entry:
        (Path(settings.media_dir) / entry["file"]).unlink(missing_ok=True)
    meta[slot] = None
    await _put(session, ABOUT_KEY, meta)
    return await about(session)


def qr_url() -> str | None:
    for ext in ("png", "jpg", "webp"):
        path = Path(settings.media_dir) / f"qr.{ext}"
        if path.exists():
            return f"/api/v1/store/media/qr.{ext}?v={int(path.stat().st_mtime)}"
    return None


def media_path(name: str) -> tuple[Path, str]:
    stem, _, ext = name.partition(".")
    if stem not in MEDIA_SLOTS or ext not in CONTENT_TYPES:
        raise ApiError("not_found", 404, "Not found.")
    path = Path(settings.media_dir) / f"{stem}.{ext}"
    if not path.exists():
        raise ApiError("not_found", 404, "Not found.")
    return path, CONTENT_TYPES[ext]


async def recent_outbox(session: AsyncSession, limit: int) -> list[dict]:
    rows = (
        await session.execute(
            select(OutboundMessage).order_by(OutboundMessage.id.desc()).limit(limit)
        )
    ).scalars()
    return [
        {
            "id": m.id,
            "channel": m.channel,
            "recipient": f"{m.recipient[:4]}***{m.recipient[-4:]}",
            "kind": m.kind,
            "status": m.status,
            "attempts": m.attempts,
            "last_error": m.last_error,
            "created_at": m.created_at.isoformat(),
            "sent_at": m.sent_at.isoformat() if m.sent_at else None,
        }
        for m in rows
    ]
