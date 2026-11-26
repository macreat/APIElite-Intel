from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

PrintType = Literal["laser", "normal", "photo"]
Paper = Literal["bond", "opalina"]


class UploadCreateRequest(BaseModel):
    filename: str
    content_type: str
    size_bytes: int


class UploadCreateResponse(BaseModel):
    upload_id: str
    upload_url: str
    expires_at: datetime


class UploadPutResponse(BaseModel):
    upload_id: str
    kind: str
    pages: int | None


class FileOptionsIn(BaseModel):
    upload_id: str
    copies: int = Field(default=1, ge=1, le=999)
    page_range: str | None = None
    color: bool = False
    size: str = "carta"
    duplex: bool = False
    # laser: receipts and barcodes (bond or opalina); normal: everyday inkjet; photo: photo paper.
    print_type: PrintType = "normal"
    paper: Paper = "bond"


class QuoteRequest(BaseModel):
    files: list[FileOptionsIn]


class QuoteFileOut(BaseModel):
    upload_id: str
    printed_pages: int | None
    subtotal: int | None


class QuoteResponse(BaseModel):
    files: list[QuoteFileOut]
    total: int
    estimated: bool


class PrintJobCreate(BaseModel):
    files: list[FileOptionsIn]
    payment_method: str
    customer_name: str | None = None
    customer_phone: str | None = None
    deposit: bool = False
    # Welcome bonus code; signed-in customers get their own without typing it.
    bonus_code: str | None = Field(default=None, max_length=20)


class PrintJobCreated(BaseModel):
    order_id: str
    status: str
    amount: int
    currency: str = "COP"
    tracking_code: str
    pickup_code: str | None
    checkout_url: str | None = None
    estimated: bool


class PrintRateOut(BaseModel):
    key: str
    price_cop: int
    reference: bool

    model_config = {"from_attributes": True}


class WhatsAppIntentIn(BaseModel):
    print_type: PrintType
    color: bool = False
    paper: Paper = "bond"
    customer_name: str | None = Field(default=None, max_length=120)


class WhatsAppIntentOut(BaseModel):
    reference: str
    message: str
    whatsapp: str | None
