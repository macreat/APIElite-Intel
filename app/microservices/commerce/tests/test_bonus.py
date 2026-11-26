"""Welcome bonus: issued at signup with a welcome email, 10 % off printing and stationery,
single use (by code or automatically for its owner), and given back if the order is cancelled."""

import pytest
from helpers import run

from commerce.config import settings
from commerce.modules.notify import channels
from commerce.ratelimit import limiter


@pytest.fixture(autouse=True)
def _fresh_limits():
    limiter.clear()
    yield
    limiter.clear()


def auth_header(token):
    return {"Authorization": f"Bearer {token}"}


def _register(client, *, email="ana@example.com", phone="3157771234", offers=True):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Ana Rosero",
            "phone": phone,
            "email": email,
            "password": "Pasto-Nariño-2026",
            "accepts_privacy": True,
            "accepts_offers": offers,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["access_token"]


def _product(client):
    products = client.get("/api/v1/products", params={"page_size": 60}).json()["items"]
    return next(p for p in products if p["price_cop"] >= 1000)


def _checkout(client, product, key, token=None, code=None):
    body = {
        "items": [{"product_id": product["id"], "quantity": 1}],
        "payment_method": "store",
        "customer_name": "Ana",
        "customer_phone": "3157771234",
    }
    if code:
        body["bonus_code"] = code
    headers = {"Idempotency-Key": key, **(auth_header(token) if token else {})}
    return client.post("/api/v1/cart/checkout", json=body, headers=headers)


def test_signup_issues_a_bonus_and_queues_the_welcome_email(client, monkeypatch):
    sent = []

    async def fake_send(recipient, body, attachment=None, subject=None):
        sent.append((recipient, subject, body))
        return channels.DeliveryResult(ok=True, provider_id="re_1")

    monkeypatch.setattr(settings, "resend_api_key", "re_test")
    monkeypatch.setattr(channels.email, "send", fake_send)
    token = _register(client)

    bonus = client.get("/api/v1/bonus/me", headers=auth_header(token)).json()
    assert bonus["percent"] == 10
    assert bonus["status"] == "active"
    assert bonus["services"] == ["print", "catalog"]
    assert bonus["code"].startswith("ELITE-")

    from commerce.modules.notify.service import deliver_due

    run(deliver_due)
    assert len(sent) == 1
    recipient, subject, html = sent[0]
    assert recipient == "ana@example.com"
    assert "Ya eres cliente" in subject
    assert bonus["code"] in html
    assert "serás de los primeros" in html


def test_email_is_skipped_not_lost_when_resend_is_not_configured(client):
    token = _register(client)
    assert client.get("/api/v1/bonus/me", headers=auth_header(token)).json()["status"] == "active"


def test_signed_in_customer_gets_the_discount_once(client):
    token = _register(client)
    product = _product(client)
    price = product["price_cop"]

    first = _checkout(client, product, "bonus-1", token=token)
    assert first.status_code in (200, 201), first.text
    expected = price - price * 10 // 100 // 100 * 100
    assert first.json()["amount"] == expected

    track = client.get(f"/api/v1/orders/track/{first.json()['tracking_code']}").json()
    assert track["discount_cop"] == price - expected

    second = _checkout(client, product, "bonus-2", token=token)
    assert second.json()["amount"] == price
    assert client.get("/api/v1/bonus/me", headers=auth_header(token)).json()["status"] == "used"


def test_a_guest_can_use_a_code_and_it_cannot_be_reused(client):
    token = _register(client)
    code = client.get("/api/v1/bonus/me", headers=auth_header(token)).json()["code"]
    product = _product(client)

    checked = client.get(f"/api/v1/bonus/check?code={code.lower()}&service=catalog")
    assert checked.status_code == 200
    assert checked.json()["percent"] == 10

    used = _checkout(client, product, "guest-1", code=code)
    assert used.status_code in (200, 201)
    assert used.json()["amount"] < product["price_cop"]

    again = _checkout(client, product, "guest-2", code=code)
    assert again.status_code == 422
    assert again.json()["error"]["code"] == "bonus_used"


def test_unknown_code_and_recharges_are_rejected(client):
    assert client.get("/api/v1/bonus/check?code=ELITE-ZZZZZZ").status_code == 422
    token = _register(client)
    code = client.get("/api/v1/bonus/me", headers=auth_header(token)).json()["code"]
    response = client.get(f"/api/v1/bonus/check?code={code}&service=topup")
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "bonus_not_applicable"


def test_refunded_order_gives_the_bonus_back(client):
    token = _register(client)
    product = _product(client)
    order = _checkout(client, product, "bonus-cancel", token=token).json()
    assert client.get("/api/v1/bonus/me", headers=auth_header(token)).json()["status"] == "used"

    from commerce.modules.orders.service import get_order, transition

    async def fail_and_refund(session):
        row = await get_order(session, order["order_id"])
        for status in ("IN_PROGRESS", "FAILED", "REFUNDED"):
            await transition(
                session, row, status, actor_type="operator", source="test", reason="sin papel"
            )

    run(fail_and_refund)
    assert client.get("/api/v1/bonus/me", headers=auth_header(token)).json()["status"] == "active"
