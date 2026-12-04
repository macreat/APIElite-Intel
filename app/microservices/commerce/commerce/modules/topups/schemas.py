from typing import Literal

from pydantic import BaseModel, Field


class OperatorOut(BaseModel):
    id: str
    name: str
    color: str | None

    model_config = {"from_attributes": True}


class PlanOut(BaseModel):
    id: str
    operator_id: str
    name: str
    kind: str
    amount_cop: int
    validity_days: int | None
    data_gb: float | None
    reference: bool
    active: bool
    description: str | None = None

    model_config = {"from_attributes": True}


class TopupCreate(BaseModel):
    operator: str
    phone: str
    plan_id: str
    payment_method: str
    customer_name: str | None = Field(default=None, max_length=120)
    deposit: bool = False


class TopupCreated(BaseModel):
    order_id: str
    status: str
    amount: int
    currency: str = "COP"
    tracking_code: str
    checkout_url: str | None = None


class PlanCreate(BaseModel):
    operator_id: str
    name: str = Field(min_length=1, max_length=120)
    kind: Literal["recarga", "paquete"]
    amount_cop: int = Field(gt=0)
    validity_days: int | None = Field(default=None, gt=0)
    data_gb: float | None = Field(default=None, gt=0)
    reference: bool = False
    active: bool = True
    description: str | None = Field(default=None, max_length=255)


class PlanUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    amount_cop: int | None = Field(default=None, gt=0)
    validity_days: int | None = None
    data_gb: float | None = None
    reference: bool | None = None
    active: bool | None = None
    description: str | None = Field(default=None, max_length=255)
