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


def test_online_payment_can_be_switched_off(client, monkeypatch):
    from commerce.config import settings

    assert (
        client.get("/api/v1/payments/methods").json().items()
        >= {
            "store": True,
            "cod": True,
            "online": True,
            "transfer": None,
        }.items()
    )
    online = create_topup(client, "k-before-off", pay="online").json()

    monkeypatch.setattr(settings, "online_payments_enabled", False)
    assert (
        client.get("/api/v1/payments/methods").json().items()
        >= {
            "store": True,
            "cod": True,
            "online": False,
            "transfer": None,
        }.items()
    )
    res = create_topup(client, "k-off", pay="online")
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "online_payments_disabled"
    # A leftover sandbox link cannot be used to approve a payment.
    token = token_of(online)
    assert (
        client.post(f"/api/v1/payments/sandbox/{token}", json={"decision": "approve"}).status_code
        == 404
    )
    assert run(lambda s: get_order(s, online["order_id"])).status == "AWAITING_PAYMENT"
    assert create_topup(client, "k-store-still", pay="store").status_code == 201


def test_unknown_payment_method_rejected(client):
    res = create_topup(client, "k-cash", pay="efectivo")
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "invalid_payment_method"
