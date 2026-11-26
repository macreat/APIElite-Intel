from fastapi import APIRouter, Depends, Header, Query, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from ...config import settings
from ...db import get_session
from ...errors import ApiError
from ...ratelimit import enforce
from ..auth.dependencies import CurrentUser, optional_claims
from ..orders.service import creation_status
from . import service
from .schemas import (
    PrintJobCreate,
    PrintJobCreated,
    PrintRateOut,
    QuoteRequest,
    QuoteResponse,
    UploadCreateRequest,
    UploadCreateResponse,
    UploadPutResponse,
    WhatsAppIntentIn,
    WhatsAppIntentOut,
)

router = APIRouter(prefix="/print-jobs", tags=["printing"])
rates_router = APIRouter(tags=["printing"])


@router.post("/uploads", response_model=UploadCreateResponse)
async def create_upload(body: UploadCreateRequest, session: AsyncSession = Depends(get_session)):
    upload_id, upload_url, expires_at = await service.create_upload_slot(
        session,
        filename=body.filename,
        content_type=body.content_type,
        size_bytes=body.size_bytes,
    )
    return UploadCreateResponse(upload_id=upload_id, upload_url=upload_url, expires_at=expires_at)


@router.put("/uploads/{upload_id}", response_model=UploadPutResponse)
async def put_upload(
    upload_id: str,
    request: Request,
    exp: int = Query(...),
    sig: str = Query(...),
    session: AsyncSession = Depends(get_session),
):
    data = await request.body()
    upload = await service.receive_upload(session, upload_id, exp, sig, data)
    return UploadPutResponse(upload_id=upload.id, kind=upload.kind, pages=upload.pages)


@router.post("/quote", response_model=QuoteResponse)
async def quote(body: QuoteRequest, session: AsyncSession = Depends(get_session)):
    files, total, estimated = await service.quote(session, body.files)
    return QuoteResponse(files=files, total=total, estimated=estimated)


@router.post("", response_model=PrintJobCreated)
async def create_print_job(
    response: Response,
    body: PrintJobCreate,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    claims: CurrentUser | None = Depends(optional_claims),
    session: AsyncSession = Depends(get_session),
):
    if not idempotency_key:
        raise ApiError("idempotency_key_required", 400, "Idempotency-Key header is required.")
    response.status_code = await creation_status(session, idempotency_key)
    order, checkout_url, estimated = await service.create_print_job(
        session,
        files=body.files,
        payment_method=body.payment_method,
        idempotency_key=idempotency_key,
        customer_name=body.customer_name,
        customer_phone=body.customer_phone,
        customer_id=claims.id if claims else None,
        deposit=body.deposit,
        bonus_code=body.bonus_code,
    )
    return PrintJobCreated(
        order_id=order.id,
        status=order.status,
        amount=order.amount_cop,
        tracking_code=order.tracking_code,
        pickup_code=order.pickup_code,
        checkout_url=checkout_url,
        estimated=estimated,
    )


@router.post("/whatsapp", response_model=WhatsAppIntentOut)
async def whatsapp_intent(
    body: WhatsAppIntentIn, request: Request, session: AsyncSession = Depends(get_session)
):
    enforce(request, "print-whatsapp", limit=10)
    intent, message = await service.create_whatsapp_intent(session, body)
    return WhatsAppIntentOut(
        reference=intent.reference, message=message, whatsapp=settings.store_whatsapp
    )


@rates_router.get("/print-rates", response_model=list[PrintRateOut])
async def list_rates(session: AsyncSession = Depends(get_session)):
    rates = await service.list_rates(session)
    return [PrintRateOut.model_validate(r) for r in rates]
