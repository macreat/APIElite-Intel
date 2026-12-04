"""Bemóvil services, print types, analytics, growth metrics and the "Conócenos" content."""

import pytest
from helpers import create_print_job, login, pdf_bytes, set_status, upload

from commerce.config import settings
from commerce.ratelimit import limiter


@pytest.fixture(autouse=True)
def _fresh_limits():
    limiter.clear()
    yield
    limiter.clear()


def bemovil(client, key, **fields):
    body = {
        "category_id": "registraduria",
        "product_id": "registro-civil",
        "reference": "1085000000",
        "customer_name": "Ana",
        "customer_phone": "3245710972",
        "payment_method": "store",
        **fields,
    }
    return client.post("/api/v1/bemovil/requests", json=body, headers={"Idempotency-Key": key})


# ---------------------------------------------------------------- Bemóvil


def test_services_catalog_lists_categories_with_steps(client):
    categories = client.get("/api/v1/bemovil/services").json()["categories"]
    ids = {c["id"] for c in categories}
    assert {"soat", "facturas", "registraduria", "tv-digital", "depositos", "recargas"} <= ids
    assert all(c["steps"] for c in categories)


def test_fixed_price_service_uses_the_official_fee(client):
    res = bemovil(client, "k-b1")
    assert res.status_code == 201, res.text
    assert res.json()["amount"] == 10800
    assert res.json()["status"] == "PENDING_OPERATOR"


def test_customer_amount_is_validated(client):
    base = {"category_id": "facturas", "product_id": "cedenar", "reference": "123"}
    assert bemovil(client, "k-b2", **base).status_code == 422
    assert bemovil(client, "k-b3", **base, amount_cop=500).status_code == 422
    ok = bemovil(client, "k-b4", **base, amount_cop=85400)
    assert ok.status_code == 201 and ok.json()["amount"] == 85400


def test_quoted_service_cannot_be_prepaid(client, monkeypatch):
    monkeypatch.setattr(settings, "transfer_account", "3012667435")
    soat = {"category_id": "soat", "product_id": "soat-moto", "reference": "ABC12D"}
    res = bemovil(client, "k-b5", **soat, payment_method="transfer")
    assert res.status_code == 422 and res.json()["error"]["code"] == "amount_required"
    assert bemovil(client, "k-b6", **soat, payment_method="cod").json()["amount"] == 0


def test_reference_is_required_and_in_store_services_are_not_online(client):
    assert bemovil(client, "k-b7", reference="").status_code == 422
    res = bemovil(client, "k-b8", category_id="depositos", product_id="nequi")
    assert res.status_code == 404


def test_bemovil_order_completes_and_staff_see_the_payload(client):
    order = bemovil(client, "k-b9").json()
    staff = login(client, "operator")
    set_status(client, staff, order["order_id"], "IN_PROGRESS")
    done = set_status(client, staff, order["order_id"], "COMPLETED")
    assert done.status_code == 200, done.text
    payload = done.json()["payload"]
    assert payload["product_name"].startswith("Copia de registro civil")
    assert payload["reference"] == "1085000000"


# ---------------------------------------------------------------- print types


def quote(client, upload_id, **opts):
    return client.post(
        "/api/v1/print-jobs/quote", json={"files": [{"upload_id": upload_id, "copies": 1, **opts}]}
    )


def test_laser_on_opalina_adds_the_paper_surcharge(client):
    upload_id = upload(client, pdf_bytes(2)).json()["upload_id"]
    laser = quote(client, upload_id, print_type="laser").json()
    opalina = quote(client, upload_id, print_type="laser", paper="opalina").json()
    assert laser["total"] == 2 * 400
    assert opalina["total"] == 2 * (400 + 700)


def test_photo_prints_use_photo_sizes(client):
    upload_id = upload(client, pdf_bytes(1)).json()["upload_id"]
    assert quote(client, upload_id, print_type="photo", size="10x15").json()["total"] == 2500
    bad = quote(client, upload_id, print_type="photo", size="oficio")
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "invalid_size"
    assert quote(client, upload_id, print_type="normal", paper="opalina").status_code == 422


def test_print_type_reaches_the_counter(client):
    upload_id = upload(client, pdf_bytes(1)).json()["upload_id"]
    order = create_print_job(client, "k-p1", upload_id, print_type="laser", paper="opalina").json()
    staff = login(client, "operator")
    listed = client.get("/api/v1/admin/orders", headers=staff).json()
    payload = next(o for o in listed if o["id"] == order["order_id"])["payload"]
    assert payload["files"][0]["print_type"] == "laser"
    assert payload["files"][0]["paper"] == "opalina"


def test_whatsapp_intent_returns_a_traceable_message(client, monkeypatch):
    monkeypatch.setattr(settings, "store_whatsapp", "573012667435")
    res = client.post(
        "/api/v1/print-jobs/whatsapp", json={"print_type": "laser", "color": True}
    ).json()
    assert res["whatsapp"] == "573012667435"
    assert res["reference"].startswith("W") and res["reference"] in res["message"]
    assert "láser a color" in res["message"]
    staff = login(client, "operator")
    notes = client.get("/api/v1/admin/notifications", headers=staff).json()["items"]
    assert notes[0]["kind"] == "whatsapp_print" and res["reference"] in notes[0]["title"]
    # Said out loud too: the file lands in the store's chat, easy to miss at the counter.
    assert "WhatsApp" in notes[0]["speak"]


# ---------------------------------------------------------------- analytics and metrics


def collect(client, **body):
    return client.post("/api/v1/analytics/collect", json={"visit_id": "v" * 20, **body})


def test_visits_time_and_events_are_summarized(client):
    collect(client, type="pageview", path="/", referrer="https://google.com/", device="mobile")
    collect(client, type="pageview", path="/pedido/K7M4QX")
    collect(client, type="ping", path="/pedido/K7M4QX", seconds=45)
    collect(client, type="ping", path="/pedido/K7M4QX", seconds=9999)  # rejected: over 600
    collect(client, type="event", name="bemovil_service", label="soat")
    collect(client, type="event", name="not-allowed")
    admin = login(client)
    summary = client.get("/api/v1/admin/analytics", params={"days": 7}, headers=admin).json()
    assert summary["visits"] == 1 and summary["pageviews"] == 2
    assert summary["avg_visit_seconds"] == 45
    assert {p["path"] for p in summary["top_pages"]} == {"/", "/pedido/:codigo"}
    assert summary["referrers"] == [{"host": "google.com", "visits": 1}]
    assert summary["devices"]["mobile"] == 1
    assert summary["events"] == [{"name": "bemovil_service", "label": "soat", "count": 1}]


def test_growth_metrics_count_realized_sales(client):
    staff = login(client)
    order = bemovil(client, "k-m1").json()
    set_status(client, staff, order["order_id"], "IN_PROGRESS")
    set_status(client, staff, order["order_id"], "COMPLETED")
    metrics = client.get("/api/v1/admin/metrics", params={"days": 7}, headers=staff).json()
    assert metrics["revenue"] == 10800
    assert metrics["orders"] == 1
    assert metrics["revenue_growth_pct"] == 100.0
    assert len(metrics["daily"]) == 7
    assert metrics["products_active"] == 159


def test_metrics_are_admin_only(client):
    staff = login(client, "operator")
    assert client.get("/api/v1/admin/metrics", headers=staff).status_code == 403


# ---------------------------------------------------------------- store info and Conócenos


PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


def test_store_info_has_location_hours_and_about(client):
    info = client.get("/api/v1/store/info").json()
    assert info["address"] == "Cra 32 # 10-48, Barrio La Aurora, Pasto, Nariño"
    assert info["hours"].startswith("Lunes a viernes, 8:00 a. m. a 6:00 p. m.")
    assert "Sábados y festivos, 8:00 a. m. a 3:00 p. m." in info["hours"]
    assert info["about"]["photo_url"] is None
    # Who attends, by name, with a message of her own for the customer.
    assert info["about"]["employee_name"] == "Nidia Gómez"
    assert info["about"]["employee_message"].startswith("¡Hola! Soy Nidia")


def test_admin_uploads_the_team_photo(client):
    admin = login(client)
    res = client.put(
        "/api/v1/admin/site/about",
        json={
            "employee_name": "Laura",
            "employee_role": "Te atiende",
            "employee_message": "Pregúntame lo que necesites.",
        },
        headers=admin,
    )
    assert res.json()["employee_name"] == "Laura"
    assert res.json()["employee_message"] == "Pregúntame lo que necesites."
    up = client.put("/api/v1/admin/site/media/photo", content=PNG, headers=admin)
    assert up.status_code == 200, up.text
    url = client.get("/api/v1/store/info").json()["about"]["photo_url"]
    assert url.startswith("/api/v1/store/media/photo.png")
    assert client.get(url).content == PNG


def test_media_upload_checks_the_content(client):
    admin = login(client)
    res = client.put("/api/v1/admin/site/media/photo", content=b"<svg>", headers=admin)
    assert res.status_code == 415
    assert client.get("/api/v1/store/media/../../etc/passwd").status_code == 404


# ---------------------------------------------------------------- print files to WhatsApp and console


def test_print_files_reach_the_store_whatsapp_and_the_console(client, monkeypatch):
    from helpers import run

    from commerce.modules.notify import channels
    from commerce.modules.notify.channels import DeliveryResult
    from commerce.modules.notify.service import deliver_due

    monkeypatch.setattr(settings, "whatsapp_bot_url", "http://bot")
    monkeypatch.setattr(settings, "whatsapp_bot_token", "t")
    monkeypatch.setattr(settings, "store_notify_whatsapp", "573001208303")
    sent = []

    async def fake_send(recipient, body, attachment=None, subject=None):
        sent.append((recipient, body, attachment))
        return DeliveryResult(ok=True, provider_id="m")

    monkeypatch.setattr(channels.whatsapp, "send", fake_send)

    pdf = pdf_bytes(2)
    upload_id = upload(client, pdf, filename="factura cliente.pdf").json()["upload_id"]
    order = create_print_job(
        client, "k-wa-doc", upload_id, print_type="laser", paper="opalina"
    ).json()
    run(deliver_due)

    documents = [s for s in sent if s[2] is not None]
    assert len(documents) == 1
    recipient, caption, attachment = documents[0]
    assert recipient == "573001208303"
    assert order["tracking_code"] in caption and "Láser" in caption and "opalina" in caption
    assert attachment.filename == "factura cliente.pdf"
    assert attachment.url.startswith(
        f"{settings.commerce_internal_url}/api/v1/agent/files/{upload_id}?exp="
    )

    staff = login(client, "operator")
    res = client.get(f"/api/v1/admin/print-files/{upload_id}", headers=staff)
    assert res.status_code == 200 and res.content == pdf
    assert "factura%20cliente.pdf" in res.headers["content-disposition"]
    assert client.get(f"/api/v1/admin/print-files/{upload_id}").status_code == 401
