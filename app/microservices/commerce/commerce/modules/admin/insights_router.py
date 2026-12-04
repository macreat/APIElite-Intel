"""Console endpoints added for the stakeholder MVP: growth, customers, visits, notifications,
transfer confirmation, the WhatsApp bot link and the "Conócenos" content."""

import csv
import io
from typing import Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from ...db import get_session
from ...errors import ApiError
from ..analytics import service as analytics_service
from ..auth.dependencies import CurrentUser, require_roles
from ..auth.service import search_customers
from ..notify import service as notify_service
from ..notify.channels import sms, whatsapp
from ..orders.models import Order
from ..payments.service import confirm_transfer
from ..printing.models import PrintUpload
from ..printing.storage import storage
from ..site import service as site_service
from . import insights
from .schemas import StaffOrderOut
from .views import staff_order

router = APIRouter(prefix="/admin", tags=["admin"])
_staff = require_roles("operator", "admin")
_admin = require_roles("admin")


@router.get("/metrics")
async def metrics(
    days: int = Query(30, ge=1, le=366),
    session: AsyncSession = Depends(get_session),
    _=Depends(_admin),
):
    return await insights.growth(session, days)


@router.get("/analytics")
async def analytics(
    days: int = Query(30, ge=1, le=366),
    session: AsyncSession = Depends(get_session),
    _=Depends(_admin),
):
    return await analytics_service.summary(session, days)


@router.get("/customers")
async def customers(
    q: str | None = Query(default=None, max_length=80),
    session: AsyncSession = Depends(get_session),
    _=Depends(_admin),
):
    users = await search_customers(session, q)
    return await insights.customers(session, users)


@router.get("/customers/offers.csv")
async def offers_csv(session: AsyncSession = Depends(get_session), _=Depends(_admin)):
    """Contacts who accepted offers, for a campaign. Only consenting customers are exported."""
    users = [u for u in await search_customers(session, None) if u.accepts_offers]
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["nombre", "celular", "correo", "acepto_ofertas"])
    for u in users:
        consent = u.offers_consent_at.isoformat() if u.offers_consent_at else ""
        writer.writerow([u.name or "", u.phone or "", u.email or "", consent])
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="clientes-ofertas.csv"'},
    )


@router.get("/notifications")
async def notifications(
    limit: int = Query(50, ge=1, le=200),
    session: AsyncSession = Depends(get_session),
    _=Depends(_staff),
):
    items, unread = await notify_service.list_staff(session, limit)
    return {"items": items, "unread": unread}


@router.post("/notifications/read", status_code=204)
async def notifications_read_all(session: AsyncSession = Depends(get_session), _=Depends(_staff)):
    await notify_service.mark_read(session)


@router.post("/notifications/{notification_id}/read", status_code=204)
async def notification_read(
    notification_id: int, session: AsyncSession = Depends(get_session), _=Depends(_staff)
):
    await notify_service.mark_read(session, notification_id)


@router.post("/orders/{order_id}/confirm-payment", response_model=StaffOrderOut)
async def confirm_payment(
    order_id: str,
    claims: CurrentUser = Depends(_staff),
    session: AsyncSession = Depends(get_session),
):
    order = await session.get(Order, order_id)
    if order is None:
        raise ApiError("not_found", 404, "Order not found.")
    order = await confirm_transfer(session, order, actor_type=claims.role, actor_id=claims.id)
    return await staff_order(session, order)


@router.get("/channels")
async def channels(_=Depends(_staff)):
    """Delivery channels: the WhatsApp bot link state (with the QR while linking) and SMS."""
    return {
        "whatsapp": await whatsapp.status(),
        "sms": {"configured": sms.configured()},
    }


@router.post("/channels/whatsapp/logout")
async def whatsapp_logout(_=Depends(_admin)):
    if not whatsapp.configured():
        raise ApiError("not_configured", 409, "The WhatsApp bot is not configured.")
    return await whatsapp.logout()


class TestMessageIn(BaseModel):
    phone: str = Field(max_length=20)
    channels: list[Literal["whatsapp", "sms"]] = ["whatsapp"]


@router.post("/channels/test", status_code=202)
async def test_message(
    body: TestMessageIn,
    session: AsyncSession = Depends(get_session),
    _=Depends(_admin),
):
    """Send a test message to a phone, to check the bot and SMS from the console."""
    recipient = notify_service.whatsapp_digits(body.phone)
    if recipient is None:
        raise ApiError("invalid_phone", 422, "Escribe un celular válido.", "phone")
    sent = []
    for channel in dict.fromkeys(body.channels):
        message = await notify_service.enqueue(
            session,
            channel=channel,
            recipient=recipient,
            body="Elite Intel: mensaje de prueba del panel. Si lo recibes, el canal funciona.",
            kind="staff.test",
        )
        sent.append({"channel": channel, "status": message.status if message else "skipped"})
    return {"queued": sent}


@router.get("/outbox")
async def outbox(
    limit: int = Query(30, ge=1, le=200),
    session: AsyncSession = Depends(get_session),
    _=Depends(_admin),
):
    return await site_service.recent_outbox(session, limit)


@router.put("/site/about")
async def update_about(
    body: site_service.AboutUpdate,
    session: AsyncSession = Depends(get_session),
    _=Depends(_admin),
):
    return await site_service.update_about(session, body)


@router.put("/site/media/{slot}")
async def upload_media(
    slot: str,
    request: Request,
    session: AsyncSession = Depends(get_session),
    _=Depends(_admin),
):
    data = await request.body()
    return await site_service.save_media(session, slot, data)


@router.delete("/site/media/{slot}")
async def delete_media(slot: str, session: AsyncSession = Depends(get_session), _=Depends(_admin)):
    return await site_service.delete_media(session, slot)


@router.get("/print-files/{upload_id}")
async def download_print_file(
    upload_id: str, session: AsyncSession = Depends(get_session), _=Depends(_staff)
):
    """The customer's file, as uploaded, so the counter can send it to the printer."""
    upload = await session.get(PrintUpload, upload_id)
    if upload is None or upload.purged_at is not None:
        raise ApiError(
            "not_found", 404, "El archivo ya no está disponible (se borra a los 7 días)."
        )
    return Response(
        content=storage.read(upload.storage_key),
        media_type=upload.content_type or "application/octet-stream",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(upload.filename)}",
            "Cache-Control": "no-store",
        },
    )
