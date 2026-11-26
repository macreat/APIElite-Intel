from datetime import UTC, datetime

from sqlalchemy import ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ...db import Base, UTCDateTime


def utcnow() -> datetime:
    return datetime.now(UTC)


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    service: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(30), nullable=False, index=True, default="CREATED")
    amount_cop: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    payment_method: Mapped[str] = mapped_column(String(10), nullable=False, default="store")
    idempotency_key: Mapped[str] = mapped_column(
        String(200), unique=True, nullable=False, index=True
    )
    tracking_code: Mapped[str] = mapped_column(String(10), unique=True, nullable=False, index=True)
    pickup_code: Mapped[str | None] = mapped_column(String(4), nullable=True)
    customer_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id"), nullable=True, index=True
    )
    customer_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    customer_phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)
    dispatched_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    acked_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    # Bank transfer: when the customer said they paid, and when staff confirmed the money.
    transfer_reported_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    payment_confirmed_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    # Set when the customer pays a deposit by transfer; the rest is paid on delivery.
    deposit_cop: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # What the shop says to the customer when the order is finished (farewell and confirmation).
    closing_message: Mapped[str | None] = mapped_column(String(500), nullable=True)
    # Welcome bonus applied at creation: amount_cop is already net of this discount.
    discount_cop: Mapped[int | None] = mapped_column(Integer, nullable=True)
    bonus_code: Mapped[str | None] = mapped_column(String(20), nullable=True)

    @property
    def amount_due_cop(self) -> int:
        """What the customer transfers before the order is prepared."""
        return self.deposit_cop or self.amount_cop

    events: Mapped[list["OrderEvent"]] = relationship(
        back_populates="order", order_by="OrderEvent.at", lazy="selectin"
    )


class OrderEvent(Base):
    __tablename__ = "order_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), nullable=False, index=True)
    from_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    to_status: Mapped[str] = mapped_column(String(30), nullable=False)
    actor_type: Mapped[str] = mapped_column(String(20), nullable=False)
    actor_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    source: Mapped[str | None] = mapped_column(String(40), nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)

    order: Mapped["Order"] = relationship(back_populates="events")
