from datetime import datetime

from pydantic import BaseModel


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

    model_config = {"from_attributes": True}


class OrderTrackOut(BaseModel):
    tracking_code: str
    service: str
    status: str
    amount_cop: int
    pickup_code: str | None
    customer_phone_masked: str | None
    timeline: list[OrderEventOut]
    notifications: list[str]


class AdminOrderPatch(BaseModel):
    status: str
    reason: str | None = None
    pickup_code: str | None = None
