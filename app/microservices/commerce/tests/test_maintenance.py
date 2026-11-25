"""Clearing the test activity before real-time trials keeps what the store set up."""

from pathlib import Path

from helpers import create_print_job, create_topup, login, pdf_bytes, run, upload
from sqlalchemy import func, select

from commerce.config import settings
from commerce.maintenance import reset_test_data
from commerce.modules.auth.models import User
from commerce.modules.catalog.models import Product
from commerce.modules.orders.models import Order


def count(model):
    return run(lambda s: s.scalar(select(func.count()).select_from(model)))


def test_reset_clears_activity_and_keeps_the_setup(client):
    # Activity of every kind: a customer, orders of two services, a print file, a sale, visits.
    customer = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Cliente Prueba",
            "phone": "3245710972",
            "email": "cliente@example.com",
            "password": "Papeleria-Aurora-77",
            "accepts_offers": True,
            "accepts_privacy": True,
        },
    )
    assert customer.status_code == 201, customer.text
    create_topup(client, "k-reset-1")
    upload_id = upload(client, pdf_bytes(2)).json()["upload_id"]
    create_print_job(client, "k-reset-2", upload_id)
    product = client.get("/api/v1/products?page_size=1").json()["items"][0]
    sold = client.post(
        "/api/v1/cart/checkout",
        json={"items": [{"product_id": product["id"], "quantity": 1}], "payment_method": "store"},
        headers={"Idempotency-Key": "k-reset-3"},
    )
    assert sold.status_code == 201, sold.text
    client.post(
        "/api/v1/analytics/collect",
        json={"visit_id": "v" * 20, "type": "pageview", "path": "/"},
    )
    stock_before = product["stock"]
    assert run(lambda s: s.get(Product, product["id"])).stock == stock_before - 1
    products = count(Product)

    deleted = run(reset_test_data)

    assert deleted["orders"] == 3 and count(Order) == 0
    assert deleted["users (clientes)"] == 1
    assert not list(Path(settings.upload_dir).glob(f"{upload_id}*"))
    assert client.get("/api/v1/admin/notifications", headers=login(client)).json()["items"] == []
    # The setup stays: staff log in, catalog and plans are there, stock is back to the seed.
    assert run(lambda s: s.scalar(select(func.count()).where(User.role == "admin"))) == 1
    assert login(client, "operator")
    assert count(Product) == products
    assert run(lambda s: s.get(Product, product["id"])).stock == stock_before
    assert client.get("/api/v1/topups/operators").json()
    visits = client.get("/api/v1/admin/analytics?days=7", headers=login(client)).json()
    assert visits["visits"] == 0
