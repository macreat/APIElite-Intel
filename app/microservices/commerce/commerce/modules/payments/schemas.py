from pydantic import BaseModel


class SandboxSummary(BaseModel):
    token: str
    order_id: str
    amount_cop: int
    status: str
    service: str


class SandboxDecision(BaseModel):
    decision: str  # "approve" | "decline"


class WebhookBody(BaseModel):
    event_id: str
    type: str
    payment_id: str
