from datetime import UTC, datetime

from sqlalchemy import Boolean, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from ...db import Base, UTCDateTime


def utcnow() -> datetime:
    return datetime.now(UTC)


class PrintUpload(Base):
    __tablename__ = "print_uploads"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    content_type: Mapped[str | None] = mapped_column(String(120), nullable=True)
    kind: Mapped[str | None] = mapped_column(String(10), nullable=True)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pages: Mapped[int | None] = mapped_column(Integer, nullable=True)
    storage_key: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    purged_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)


class PrintFile(Base):
    __tablename__ = "print_files"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), nullable=False, index=True)
    upload_id: Mapped[str] = mapped_column(ForeignKey("print_uploads.id"), nullable=False)
    copies: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    page_range: Mapped[str | None] = mapped_column(String(120), nullable=True)
    printed_pages: Mapped[int | None] = mapped_column(Integer, nullable=True)
    color: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    size: Mapped[str] = mapped_column(String(10), nullable=False, default="carta")
    duplex: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    subtotal_cop: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # laser (receipts, barcodes), normal (inkjet) or photo; paper is "bond" or "opalina" (laser).
    print_type: Mapped[str] = mapped_column(String(10), nullable=False, default="normal")
    paper: Mapped[str] = mapped_column(String(10), nullable=False, default="bond")


class WhatsAppPrintIntent(Base):
    """A customer chose to send the file over WhatsApp. The reference travels in the message,
    so the operator can match the chat with the print type the customer picked."""

    __tablename__ = "whatsapp_print_intents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    reference: Mapped[str] = mapped_column(String(10), unique=True, nullable=False, index=True)
    print_type: Mapped[str] = mapped_column(String(10), nullable=False)
    color: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    paper: Mapped[str] = mapped_column(String(10), nullable=False, default="bond")
    customer_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)


class PrintRate(Base):
    __tablename__ = "print_rates"

    key: Mapped[str] = mapped_column(String(30), primary_key=True)
    price_cop: Mapped[int] = mapped_column(Integer, nullable=False)
    reference: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
