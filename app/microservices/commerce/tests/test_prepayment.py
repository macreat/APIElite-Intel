"""From $10.000 an order is paid by transfer or QR first: in full or with a 50 % deposit."""

import pytest
from helpers import create_topup, login

from commerce.config import settings
from commerce.modules.orders.service import deposit_for

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


@pytest.fixture(autouse=True)
def prepay(monkeypatch):
    monkeypatch.setattr(settings, "prepay_threshold_cop", 10_000)
    monkeypatch.setattr(settings, "deposit_percent", 50)
    monkeypatch.setattr(settings, "transfer_account", "3012667435")
    monkeypatch.setattr(settings, "transfer_bank", "Nequi")


def topup(client, key, plan, pay, deposit=False):
    return client.post(
        "/api/v1/topups",
        json={
            "operator": "claro",
            "phone": "3245710972",
            "plan_id": plan,
            "payment_method": pay,
            "deposit": deposit,
        },
        headers={"Idempotency-Key": key},
    )


def test_below_the_threshold_store_and_cod_still_work(client):
    assert topup(client, "k1", "claro-rec-5k", "store").json()["status"] == "PENDING_OPERATOR"
    assert topup(client, "k2", "claro-paq-14-6d-9k", "cod").json()["status"] == "PENDING_OPERATOR"


@pytest.mark.parametrize("pay", ["store", "cod"])
def test_from_the_threshold_pay_later_is_refused(client, pay):
    res = topup(client, f"k-{pay}", "claro-rec-10k", pay)
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "prepayment_required"


def test_full_transfer_waits_for_the_whole_amount(client):
    created = topup(client, "k3", "claro-rec-20k", "transfer").json()
    assert created["status"] == "AWAITING_PAYMENT"
    track = client.get(f"/api/v1/orders/track/{created['tracking_code']}").json()
    assert track["deposit_cop"] is None and track["amount_due_cop"] == 20_000


def test_deposit_is_half_rounded_up_and_releases_the_order_when_confirmed(client):
    created = topup(client, "k4", "claro-paq-75-20d-25k", "transfer", deposit=True).json()
    track = client.get(f"/api/v1/orders/track/{created['tracking_code']}").json()
    assert track["amount_cop"] == 25_000
    assert track["deposit_cop"] == 12_500 and track["amount_due_cop"] == 12_500
    staff = login(client, "operator")
    confirmed = client.post(
        f"/api/v1/admin/orders/{created['order_id']}/confirm-payment", headers=staff
    )
    assert confirmed.json()["status"] == "PENDING_OPERATOR"
    assert confirmed.json()["deposit_cop"] == 12_500
    note = client.get("/api/v1/admin/notifications", headers=staff).json()["items"][0]
    assert "12.500" in note["speak"]


def test_deposit_only_for_transfers_from_the_threshold(client):
    res = topup(client, "k5", "claro-rec-5k", "transfer", deposit=True)
    assert res.status_code == 422 and res.json()["error"]["code"] == "deposit_not_allowed"


def test_quoted_orders_are_not_blocked(client):
    res = client.post(
        "/api/v1/bemovil/requests",
        json={
            "category_id": "soat",
            "product_id": "soat-moto",
            "reference": "ABC12D",
            "customer_name": "Ana",
            "customer_phone": "3245710972",
            "payment_method": "cod",
        },
        headers={"Idempotency-Key": "k6"},
    )
    assert res.status_code == 201


def test_rounding():
    assert deposit_for(10_000) == 5_000
    assert deposit_for(10_050) == 5_100
    assert deposit_for(15_000) == 7_500


def test_methods_expose_the_rule_and_the_qr(client):
    methods = client.get("/api/v1/payments/methods").json()
    assert methods["prepay_threshold_cop"] == 10_000 and methods["deposit_percent"] == 50
    assert methods["transfer"]["qr_url"] is None
    admin = login(client)
    assert client.put("/api/v1/admin/site/media/qr", content=PNG, headers=admin).status_code == 200
    qr = client.get("/api/v1/payments/methods").json()["transfer"]["qr_url"]
    assert qr.startswith("/api/v1/store/media/qr.png")
    assert client.get(qr).content == PNG


def test_existing_helpers_still_create_store_orders_below(client):
    assert create_topup(client, "k7", plan="claro-rec-5k").status_code == 201
