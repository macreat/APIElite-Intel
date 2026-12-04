from sqlalchemy import Boolean, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from ...db import Base


class Operator(Base):
    __tablename__ = "operators"

    id: Mapped[str] = mapped_column(String(30), primary_key=True)
    name: Mapped[str] = mapped_column(String(60), nullable=False)
    color: Mapped[str | None] = mapped_column(String(10), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Plan(Base):
    __tablename__ = "plans"

    id: Mapped[str] = mapped_column(String(60), primary_key=True)
    operator_id: Mapped[str] = mapped_column(ForeignKey("operators.id"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    amount_cop: Mapped[int] = mapped_column(Integer, nullable=False)
    validity_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    data_gb: Mapped[float | None] = mapped_column(Float, nullable=True)
    reference: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    # What the package includes beyond data (minutes, SMS, apps), as Bemóvil lists it.
    description: Mapped[str | None] = mapped_column(String(255), nullable=True)


class TopupDetail(Base):
    __tablename__ = "topup_details"

    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), primary_key=True)
    operator_id: Mapped[str] = mapped_column(ForeignKey("operators.id"), nullable=False)
    plan_id: Mapped[str] = mapped_column(ForeignKey("plans.id"), nullable=False)
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
