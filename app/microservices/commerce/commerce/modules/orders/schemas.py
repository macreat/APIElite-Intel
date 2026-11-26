from datetime import datetime

from pydantic import BaseModel, Field


class OrderEventOut(BaseModel):
    from_status: str | None
    to_status: str
    actor_type: str
    reason: str | None
    at: datetime

    model_config = {"from_attributes": True}


class OrderOut(BaseModel):
    id: str
    service: str
    status: str
    amount_cop: int
    payment_method: str
    tracking_code: str
    pickup_code: str | None
    customer_name: str | None
    customer_phone: str | None
    created_at: datetime
    updated_at: datetime
    transfer_reported_at: datetime | None = None
    payment_confirmed_at: datetime | None = None
    deposit_cop: int | None = None
    amount_due_cop: int = 0
    closing_message: str | None = None
    discount_cop: int | None = None
    bonus_code: str | None = None

    model_config = {"from_attributes": True}


class TransferDetails(BaseModel):
    account: str
    bank: str | None = None
    holder: str | None = None
    expires_in_hours: int
    qr_url: str | None = None


class OrderTrackOut(BaseModel):
    tracking_code: str
    service: str
    status: str
    amount_cop: int
    payment_method: str
    deposit_cop: int | None = None
    amount_due_cop: int = 0
    pickup_code: str | None
    customer_phone_masked: str | None
    timeline: list[OrderEventOut]
    notifications: list[str]
    created_at: datetime
    # Present while a transfer order waits for its money.
    transfer: TransferDetails | None = None
    transfer_reported_at: datetime | None = None
    # The shop's farewell and confirmation message, once the order is finished.
    closing_message: str | None = None
    discount_cop: int | None = None


class AdminOrderPatch(BaseModel):
    status: str
    reason: str | None = None
    pickup_code: str | None = None
    # Optional when finishing an order: sent to the customer and shown on the tracking page.
    customer_message: str | None = Field(default=None, max_length=500)
