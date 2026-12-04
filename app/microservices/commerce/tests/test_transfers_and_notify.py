"""Bank transfer and cash on delivery, staff notifications and the WhatsApp/SMS outbox."""

from datetime import UTC, datetime, timedelta

import pytest
from helpers import create_topup, login, run, set_status

from commerce.config import settings
from commerce.modules.notify import channels
from commerce.modules.notify.channels import DeliveryResult
from commerce.modules.notify.models import OutboundMessage
from commerce.modules.notify.service import deliver_due
from commerce.modules.orders.models import Order
from commerce.modules.orders.service import expire_stale_payments, get_order


@pytest.fixture
def transfer(monkeypatch):
    monkeypatch.setattr(settings, "transfer_account", "3012667435")
    monkeypatch.setattr(settings, "transfer_bank", "Nequi")


@pytest.fixture
def bot(monkeypatch):
    """A connected WhatsApp bot that records what it sends."""
    sent: list[tuple[str, str]] = []
    monkeypatch.setattr(settings, "whatsapp_bot_url", "http://bot")
    monkeypatch.setattr(settings, "whatsapp_bot_token", "t")
    monkeypatch.setattr(settings, "store_notify_whatsapp", "573012667435")

    async def fake_send(recipient, body, attachment=None, subject=None):
        sent.append((recipient, body))
        return DeliveryResult(ok=True, provider_id=f"m{len(sent)}")

    monkeypatch.setattr(channels.whatsapp, "send", fake_send)
    return sent


def outbox():
    async def _q(session):
        from sqlalchemy import select

        return list((await session.execute(select(OutboundMessage))).scalars())

    return run(_q)


def flush():
    return run(deliver_due)


def test_transfer_is_unavailable_until_configured(client):
    res = create_topup(client, "k-t0", pay="transfer")
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "transfer_unavailable"


def test_cash_on_delivery_goes_straight_to_the_counter(client):
    created = create_topup(client, "k-cod", pay="cod").json()
    assert created["status"] == "PENDING_OPERATOR"


def test_transfer_waits_for_staff_confirmation(client, transfer, bot):
    created = create_topup(client, "k-t1", pay="transfer", phone="3245710972").json()
    assert created["status"] == "AWAITING_PAYMENT"
    track = client.get(f"/api/v1/orders/track/{created['tracking_code']}").json()
    assert track["transfer"]["account"] == "3012667435"
    assert track["payment_method"] == "transfer"

    reported = client.post(f"/api/v1/orders/track/{created['tracking_code']}/transfer-reported")
    assert reported.status_code == 200
    assert reported.json()["transfer_reported_at"] is not None

    staff = login(client, "operator")
    notes = client.get("/api/v1/admin/notifications", headers=staff).json()
    kinds = [n["kind"] for n in notes["items"]]
    assert "transfer_reported" in kinds and notes["unread"] >= 1
    spoken = next(n for n in notes["items"] if n["kind"] == "transfer_reported")
    assert spoken["speak"]

    confirmed = client.post(
        f"/api/v1/admin/orders/{created['order_id']}/confirm-payment", headers=staff
    )
    assert confirmed.status_code == 200, confirmed.text
    assert confirmed.json()["status"] == "PENDING_OPERATOR"
    assert confirmed.json()["payment_confirmed_at"] is not None

    notes = client.get("/api/v1/admin/notifications", headers=staff).json()["items"]
    assert notes[0]["kind"] == "payment_confirmed"
    assert "Pago recibido" in notes[0]["speak"]

    flush()
    recipients = [r for r, _ in bot]
    # The customer gets the instructions and the confirmation; the store gets its alerts.
    assert recipients.count("573245710972") == 2
    assert "573012667435" in recipients
    assert any("recibimos tu pago" in body for _, body in bot)


def test_a_new_transfer_order_alerts_the_store_right_away(client, transfer, bot):
    """Top-ups default to transfer: before, the store only got a silent console entry until
    the customer reported the payment, so new top-ups seemed to never arrive."""
    created = create_topup(client, "k-t5", pay="transfer", phone="3245710972").json()
    staff = login(client, "operator")
    note = client.get("/api/v1/admin/notifications", headers=staff).json()["items"][0]
    assert note["kind"] == "awaiting_transfer"
    assert created["tracking_code"] in note["title"] and "Nuevo pedido" in note["title"]
    # It names what was ordered: the topup details exist by the time the alert is built.
    assert "Claro" in note["body"] and "3245710972" in note["body"]
    assert note["speak"] and "Nuevo pedido" in note["speak"]

    flush()
    store_alerts = [body for r, body in bot if r == "573012667435"]
    assert any(created["tracking_code"] in body for body in store_alerts)


def test_confirming_twice_is_rejected(client, transfer):
    created = create_topup(client, "k-t2", pay="transfer").json()
    staff = login(client, "operator")
    url = f"/api/v1/admin/orders/{created['order_id']}/confirm-payment"
    assert client.post(url, headers=staff).status_code == 200
    assert client.post(url, headers=staff).status_code == 409


def test_report_only_for_waiting_transfers(client):
    created = create_topup(client, "k-t3", pay="store").json()
    res = client.post(f"/api/v1/orders/track/{created['tracking_code']}/transfer-reported")
    assert res.status_code == 409


def test_unconfirmed_transfers_expire_after_the_window(client, transfer):
    created = create_topup(client, "k-t4", pay="transfer").json()

    async def age_and_sweep(session):
        order = await get_order(session, created["order_id"])
        order.created_at = datetime.now(UTC) - timedelta(hours=settings.transfer_expiry_hours + 1)
        await session.commit()
        return await expire_stale_payments(session, settings.payment_expiry_minutes)

    assert run(age_and_sweep) == 1
    assert run(lambda s: get_order(s, created["order_id"])).status == "CANCELLED"


def test_completed_topup_notifies_the_customer(client, bot):
    created = create_topup(client, "k-n1", phone="3245710972").json()
    staff = login(client, "operator")
    set_status(client, staff, created["order_id"], "IN_PROGRESS")
    set_status(client, staff, created["order_id"], "COMPLETED")
    flush()
    texts = [body for r, body in bot if r == "573245710972"]
    assert any("fue exitosa" in t for t in texts)


def test_unconfigured_channels_are_skipped_not_lost(client):
    create_topup(client, "k-n2", phone="3245710972")
    staff = login(client, "operator")
    order_id = run(lambda s: _first_order_id(s))
    set_status(client, staff, order_id, "IN_PROGRESS")
    set_status(client, staff, order_id, "COMPLETED")
    rows = outbox()
    assert rows and all(m.status == "skipped" for m in rows)


async def _first_order_id(session):
    from sqlalchemy import select

    return (await session.execute(select(Order.id))).scalars().first()


def test_failed_delivery_retries_then_gives_up(client, monkeypatch, bot):
    calls = {"n": 0}

    async def flaky(recipient, body, attachment=None, subject=None):
        calls["n"] += 1
        return DeliveryResult(ok=False, error="bot offline")

    monkeypatch.setattr(channels.whatsapp, "send", flaky)
    monkeypatch.setattr(settings, "outbox_max_attempts", 2)
    staff = login(client)
    client.post("/api/v1/admin/channels/test", json={"phone": "3245710972"}, headers=staff)
    flush()
    row = outbox()[-1]
    assert row.status == "pending" and row.attempts == 1 and row.last_error == "bot offline"

    async def make_due(session):
        msg = await session.get(OutboundMessage, row.id)
        msg.next_attempt_at = datetime.now(UTC) - timedelta(seconds=1)
        await session.commit()
        return await deliver_due(session)

    run(make_due)
    assert outbox()[-1].status == "failed"


def test_otp_travels_by_whatsapp_when_the_bot_is_connected(client, bot):
    res = client.post("/api/v1/auth/otp", json={"phone": "3245710972"}).json()
    assert res["channel"] == "whatsapp"
    flush()
    assert any(r == "573245710972" and res["dev_code"] in body for r, body in bot)


def test_notifications_mark_read(client):
    create_topup(client, "k-n3")
    staff = login(client, "operator")
    assert client.get("/api/v1/admin/notifications", headers=staff).json()["unread"] >= 1
    assert client.post("/api/v1/admin/notifications/read", headers=staff).status_code == 204
    assert client.get("/api/v1/admin/notifications", headers=staff).json()["unread"] == 0


def test_search_order_by_tracking_code(client):
    created = create_topup(client, "k-s1").json()
    create_topup(client, "k-s2")
    staff = login(client, "operator")
    found = client.get(
        "/api/v1/admin/orders", params={"q": created["tracking_code"].lower()}, headers=staff
    ).json()
    assert [o["tracking_code"] for o in found] == [created["tracking_code"]]


def test_sms_never_carries_links():
    from commerce.modules.notify.service import sms_text

    body = "Elite Intel: recibimos tu pago de $12.500. Tu pedido RPHBK9 ya está en preparación. Estado: https://xn--lit-9lad.com/pedido/RPHBK9"
    assert (
        sms_text(body)
        == "Elite Intel: recibimos tu pago de $12.500. Tu pedido RPHBK9 ya está en preparación."
    )


def test_closing_message_reaches_the_customer(client, bot):
    """Finishing an order with a farewell message: saved, shown when tracking, sent by WhatsApp."""
    created = create_topup(client, "k-close", phone="3245710972").json()
    staff = login(client, "operator")
    set_status(client, staff, created["order_id"], "IN_PROGRESS")
    message = "¡Gracias por elegir Élité Intel! Tu recarga quedó lista. Te esperamos pronto."
    res = client.patch(
        f"/api/v1/admin/orders/{created['order_id']}",
        json={"status": "COMPLETED", "customer_message": message},
        headers=staff,
    )
    assert res.status_code == 200, res.text
    assert res.json()["closing_message"] == message

    track = client.get(f"/api/v1/orders/track/{created['tracking_code']}").json()
    assert track["status"] == "COMPLETED" and track["closing_message"] == message

    flush()
    assert any(message in body for r, body in bot if r == "573245710972")


def test_no_closing_message_on_failure(client):
    """A message only goes with a finished order; a failure keeps its reason."""
    created = create_topup(client, "k-close-2").json()
    staff = login(client, "operator")
    set_status(client, staff, created["order_id"], "IN_PROGRESS")
    res = client.patch(
        f"/api/v1/admin/orders/{created['order_id']}",
        json={"status": "FAILED", "reason": "número inválido", "customer_message": "hola"},
        headers=staff,
    )
    assert res.status_code == 200, res.text
    assert res.json()["closing_message"] is None
