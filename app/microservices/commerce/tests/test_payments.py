"""specs/payments."""

import json

from helpers import create_topup, run

from commerce.modules.orders.service import get_order
from commerce.security import sign_webhook_body


def token_of(created):
    return created["checkout_url"].rsplit("/", 1)[-1]


def test_sandbox_approval(client):
    created = create_topup(client, "k-pay", pay="online").json()
    assert created["status"] == "AWAITING_PAYMENT"
    assert created["checkout_url"].startswith("http://testserver/pago/")
    token = token_of(created)
    summary = client.get(f"/api/v1/payments/sandbox/{token}").json()
    assert summary["amount_cop"] == 15000
    res = client.post(f"/api/v1/payments/sandbox/{token}", json={"decision": "approve"})
    assert res.status_code == 200
    assert run(lambda s: get_order(s, created["order_id"])).status == "PENDING_OPERATOR"


def test_sandbox_decline_cancels(client):
    created = create_topup(client, "k-decline", pay="online").json()
    client.post(f"/api/v1/payments/sandbox/{token_of(created)}", json={"decision": "decline"})
    assert run(lambda s: get_order(s, created["order_id"])).status == "CANCELLED"


def test_forged_webhook(client):
    created = create_topup(client, "k-forged", pay="online").json()
    body = json.dumps(
        {"event_id": "e1", "type": "payment.approved", "payment_id": token_of(created)}
    ).encode()
    res = client.post(
        "/api/v1/payments/webhook", content=body, headers={"X-Signature": "sha256=deadbeef"}
    )
    assert res.status_code == 401
    assert run(lambda s: get_order(s, created["order_id"])).status == "AWAITING_PAYMENT"


def test_duplicate_webhook_is_a_no_op(client):
    created = create_topup(client, "k-dup", pay="online").json()
    body = json.dumps(
        {"event_id": "e2", "type": "payment.approved", "payment_id": token_of(created)}
    ).encode()
    headers = {"X-Signature": f"sha256={sign_webhook_body(body)}"}
    assert client.post("/api/v1/payments/webhook", content=body, headers=headers).json() == {
        "status": "processed"
    }
    assert client.post("/api/v1/payments/webhook", content=body, headers=headers).json() == {
        "status": "ignored"
    }
    events = run(lambda s: get_order(s, created["order_id"])).events
    assert [e.to_status for e in events].count("PENDING_OPERATOR") == 1


def test_store_payment(client):
    created = create_topup(client, "k-shop").json()
    assert created["checkout_url"] is None
    assert created["status"] == "PENDING_OPERATOR"
