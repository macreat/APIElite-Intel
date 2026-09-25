"""specs/order-lifecycle: state machine, idempotency, audit, tracking, expiry."""

from datetime import UTC, datetime, timedelta

from helpers import create_print_job, create_topup, login, pdf_bytes, run, set_status, upload
from sqlalchemy import update

from commerce.modules.orders.models import Order
from commerce.modules.orders.service import expire_stale_payments, get_order


def test_valid_transition(client):
    staff = login(client, "operator")
    order_id = create_topup(client, "k-valid").json()["order_id"]
    assert set_status(client, staff, order_id, "IN_PROGRESS").status_code == 200
    res = set_status(client, staff, order_id, "COMPLETED")
    assert res.status_code == 200
    assert res.json()["status"] == "COMPLETED"


def test_illegal_jump_rejected(client):
    staff = login(client, "operator")
    created = create_topup(client, "k-jump", pay="online").json()
    assert created["status"] == "AWAITING_PAYMENT"
    res = set_status(client, staff, created["order_id"], "COMPLETED")
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "invalid_transition"
    assert run(lambda s: get_order(s, created["order_id"])).status == "AWAITING_PAYMENT"


def test_wrong_terminal_for_service(client):
    staff = login(client, "operator")
    upload_id = upload(client, pdf_bytes(1)).json()["upload_id"]
    order_id = create_print_job(client, "k-print", upload_id).json()["order_id"]
    set_status(client, staff, order_id, "IN_PROGRESS")
    res = set_status(client, staff, order_id, "COMPLETED")
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "invalid_transition"


def test_retry_returns_the_same_order(client):
    first = create_topup(client, "k-retry")
    second = create_topup(client, "k-retry")
    assert first.status_code == 201
    assert second.status_code == 200
    assert first.json()["order_id"] == second.json()["order_id"]
    staff = login(client)
    orders = client.get("/api/v1/admin/orders", headers=staff).json()
    assert len(orders) == 1


def test_missing_idempotency_key_rejected(client):
    res = client.post(
        "/api/v1/topups",
        json={
            "operator": "claro",
            "phone": "3001234567",
            "plan_id": "claro-rec-5k",
            "payment_method": "store",
        },
    )
    assert res.status_code == 400
    assert res.json()["error"]["code"] == "idempotency_key_required"


def test_failure_requires_reason(client):
    staff = login(client, "operator")
    order_id = create_topup(client, "k-reason").json()["order_id"]
    set_status(client, staff, order_id, "IN_PROGRESS")
    res = set_status(client, staff, order_id, "FAILED")
    assert res.status_code == 422
    assert run(lambda s: get_order(s, order_id)).status == "IN_PROGRESS"
    ok = set_status(client, staff, order_id, "FAILED", reason="Número no válido")
    assert ok.status_code == 200


def test_every_change_is_audited_with_actor(client):
    staff = login(client, "operator")
    order_id = create_topup(client, "k-audit").json()["order_id"]
    set_status(client, staff, order_id, "IN_PROGRESS")
    order = run(lambda s: get_order(s, order_id))
    trail = [(e.from_status, e.to_status, e.actor_type) for e in order.events]
    assert trail == [
        (None, "CREATED", "system"),
        ("CREATED", "AWAITING_PAYMENT", "system"),
        ("AWAITING_PAYMENT", "PENDING_OPERATOR", "customer"),
        ("PENDING_OPERATOR", "IN_PROGRESS", "operator"),
    ]


def test_customer_tracks_an_order(client):
    created = create_topup(client, "k-track", phone="3001234567").json()
    res = client.get(f"/api/v1/orders/track/{created['tracking_code']}")
    assert res.status_code == 200
    body = res.json()
    assert body["customer_phone_masked"] == "******4567"
    assert "3001234567" not in res.text
    assert [step["to_status"] for step in body["timeline"]][-1] == "PENDING_OPERATOR"


def test_tracking_code_alphabet(client):
    code = create_topup(client, "k-alpha").json()["tracking_code"]
    assert len(code) == 6
    assert not set(code) & set("0O1I")


def test_expiry(client):
    order_id = create_topup(client, "k-expire", pay="online").json()["order_id"]
    old = datetime.now(UTC) - timedelta(minutes=31)

    async def backdate(session):
        await session.execute(update(Order).where(Order.id == order_id).values(created_at=old))
        await session.commit()

    run(backdate)
    assert run(lambda s: expire_stale_payments(s, 30)) == 1
    order = run(lambda s: get_order(s, order_id))
    assert order.status == "CANCELLED"
    assert order.events[-1].actor_type == "system"
