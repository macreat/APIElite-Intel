from typing import Any

from pydantic import BaseModel

from ..orders.schemas import OrderOut


class StaffOrderOut(OrderOut):
    payload: dict[str, Any]


class AgentDeviceCreate(BaseModel):
    name: str


class AgentDeviceOut(BaseModel):
    id: str
    name: str
    revoked: bool
    last_seen_at: str | None = None


class AgentDeviceIssued(BaseModel):
    id: str
    name: str
    token: str
