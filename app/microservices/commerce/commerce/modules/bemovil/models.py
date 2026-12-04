from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from ...db import Base


class BemovilRequest(Base):
    """A Bemóvil service the customer ordered online (SOAT, bills, Registraduría...).
    The operator completes it in the Bemóvil backoffice, like a top-up."""

    __tablename__ = "bemovil_requests"

    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), primary_key=True)
    category_id: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    category_name: Mapped[str] = mapped_column(String(120), nullable=False)
    product_id: Mapped[str] = mapped_column(String(60), nullable=False)
    product_name: Mapped[str] = mapped_column(String(200), nullable=False)
    reference: Mapped[str | None] = mapped_column(String(200), nullable=True)
    details: Mapped[str | None] = mapped_column(Text, nullable=True)
    # fixed (official fee), customer (the customer typed the amount) or quote (store prices it)
    price_mode: Mapped[str] = mapped_column(String(10), nullable=False)
