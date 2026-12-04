"""specs/catalog."""

from helpers import login


def checkout(client, key, items, pay="store"):
    return client.post(
        "/api/v1/cart/checkout",
        json={
            "items": items,
            "payment_method": pay,
            "customer_name": "Ana",
            "customer_phone": "3001234567",
        },
        headers={"Idempotency-Key": key},
    )


def new_product(client, admin, **fields):
    body = {
        "sku": fields.pop("sku", "test-sku"),
        "name": "Producto",
        "category": "oficina",
        "price_cop": 1000,
        "stock": None,
        **fields,
    }
    res = client.post("/api/v1/admin/products", json=body, headers=admin)
    assert res.status_code in (200, 201), res.text
    return res.json()


def test_seed_loads_the_real_catalog(client):
    # 139 products from the Elite Intel price list plus 20 accessories, tech and gifts.
    page = client.get("/api/v1/products", params={"page_size": 60}).json()
    assert page["total"] == 159
    assert len(page["items"]) == 60
    first = page["items"][0]
    assert first["category_name"] and first["low_stock_threshold"] == 2
    cats = client.get("/api/v1/categories").json()
    assert sum(c["product_count"] for c in cats) == 159


def test_accent_insensitive_search(client):
    admin = login(client)
    new_product(client, admin, sku="boli-kilo", name="Bolígrafo Kilométrico")
    names = [
        p["name"] for p in client.get("/api/v1/products", params={"q": "boligrafo"}).json()["items"]
    ]
    assert "Bolígrafo Kilométrico" in names
    names = [
        p["name"]
        for p in client.get("/api/v1/products", params={"q": "KILOMETRICO"}).json()["items"]
    ]
    assert "Bolígrafo Kilométrico" in names


def test_insufficient_stock(client):
    admin = login(client)
    product = new_product(client, admin, sku="uno", name="Calculadora", stock=1)
    res = checkout(client, "k-stock", [{"product_id": product["id"], "quantity": 3}])
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "insufficient_stock"
    assert "Calculadora" in res.json()["error"]["message"]


def test_checkout_decrements_stock_and_raises_low_stock_alert(client):
    admin = login(client)
    product = new_product(client, admin, sku="tres", name="Cosedora", stock=3)
    res = checkout(client, "k-low", [{"product_id": product["id"], "quantity": 1}])
    assert res.status_code == 201
    assert res.json()["status"] == "PENDING_OPERATOR"
    assert (res.json()["amount"], res.json()["currency"]) == (1000, "COP")
    assert len(res.json()["pickup_code"]) == 4
    assert client.get(f"/api/v1/products/{product['id']}").json()["stock"] == 2
    alerts = client.get("/api/v1/admin/alerts/stock", headers=admin).json()
    assert [a["product_name"] for a in alerts] == ["Cosedora"]


def test_untracked_stock_never_blocks(client):
    admin = login(client)
    product = new_product(client, admin, sku="libre", name="Clips", stock=None)
    res = checkout(client, "k-free", [{"product_id": product["id"], "quantity": 50}])
    assert res.status_code == 201


def test_admin_categories(client):
    admin = login(client)
    created = client.post(
        "/api/v1/admin/categories", json={"slug": "arte", "name": "Arte"}, headers=admin
    )
    assert created.status_code == 201
    slugs = [c["slug"] for c in client.get("/api/v1/admin/categories", headers=admin).json()]
    assert "arte" in slugs and "escritura" in slugs


def test_admin_product_sku_derived_and_unique(client):
    admin = login(client)
    first = client.post(
        "/api/v1/admin/products", json={"name": "Regla 30 cm", "price_cop": 1500}, headers=admin
    ).json()
    second = client.post(
        "/api/v1/admin/products", json={"name": "Regla 30 cm", "price_cop": 1500}, headers=admin
    ).json()
    assert first["sku"] == "regla-30-cm" and second["sku"] == "regla-30-cm-2"
    dup = client.post(
        "/api/v1/admin/products",
        json={"sku": "regla-30-cm", "name": "x", "price_cop": 1},
        headers=admin,
    )
    assert dup.status_code == 409 and dup.json()["error"]["code"] == "sku_taken"
