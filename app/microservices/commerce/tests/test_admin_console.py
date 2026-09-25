"""specs/admin-console."""

import datetime

import pytest
from helpers import create_topup, login, set_status

from commerce.modules.connector import service as connector


def test_operator_blocked_from_crud(client):
    operator = login(client, "operator")
    res = client.post(
        "/api/v1/admin/products",
        json={"sku": "x", "name": "x", "category": "oficina", "price_cop": 1},
        headers=operator,
    )
    assert res.status_code == 403


def test_anonymous_blocked_from_queue(client):
    assert client.get("/api/v1/admin/orders").status_code == 401


def test_new_order_appears_in_real_time(client):
    token = login(client, "operator")["Authorization"].split()[1]
    with client.websocket_connect("/admin/ws") as ws:
        ws.send_json({"type": "auth", "token": token})
        created = create_topup(client, "k-live").json()
        seen = [ws.receive_json()]
        while seen[-1].get("to_status") != "PENDING_OPERATOR":
            seen.append(ws.receive_json())
        assert seen[0]["type"] == "order.created"
        assert seen[0]["order"]["id"] == created["order_id"]
        # Live events carry the same staff view as GET /admin/orders, payload included.
        assert seen[-1]["order"]["payload"]["phone"] == "3001234567"


def test_admin_ws_requires_auth(client):
    from starlette.websockets import WebSocketDisconnect

    with client.websocket_connect("/admin/ws") as ws:
        ws.send_json({"type": "auth", "token": "bad"})
        with pytest.raises(WebSocketDisconnect) as closed:
            ws.receive_json()
    assert closed.value.code == 4401


def test_deactivated_plan_hidden(client):
    admin = login(client)
    order_id = create_topup(client, "k-plan", plan="claro-rec-10k").json()["order_id"]
    client.delete("/api/v1/admin/plans/claro-rec-10k", headers=admin)
    ids = [p["id"] for p in client.get("/api/v1/topups/operators/claro/plans").json()]
    assert "claro-rec-10k" not in ids
    assert client.get(f"/api/v1/orders/{order_id}", headers=admin).status_code == 200


def test_report_totals(client):
    admin = login(client)
    for key, plan in (("k-r1", "claro-rec-10k"), ("k-r2", "claro-rec-5k")):
        order_id = create_topup(client, key, plan=plan).json()["order_id"]
        set_status(client, admin, order_id, "IN_PROGRESS")
        set_status(client, admin, order_id, "COMPLETED")
    today = datetime.date.today().isoformat()
    report = client.get("/api/v1/admin/reports/daily", params={"date": today}, headers=admin).json()
    assert "sales_by_service" in report, report
    assert report["sales_by_service"]["topup"] == 15000
    assert report["failed_count"] == 0
    assert report["median_minutes_to_close"] is not None


def test_customer_history_with_otp(client):
    sent = client.post("/api/v1/auth/otp", json={"phone": "3001112233"}).json()
    tokens = client.post(
        "/api/v1/auth/verify", json={"phone": "3001112233", "code": sent["dev_code"]}
    ).json()
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}
    assert tokens["user"]["role"] == "customer"
    assert client.get("/api/v1/orders/me", headers=headers).json() == []


def test_wrong_otp_rejected(client):
    client.post("/api/v1/auth/otp", json={"phone": "3001112233"})
    res = client.post("/api/v1/auth/verify", json={"phone": "3001112233", "code": "000000x"})
    assert res.status_code in (401, 422)


def test_connector_disabled(client, monkeypatch):
    calls = []

    async def fake_post(payload):
        calls.append(payload)

    monkeypatch.setattr(connector, "_post_with_retry", fake_post)
    admin = login(client)
    order_id = create_topup(client, "k-conn").json()["order_id"]
    set_status(client, admin, order_id, "IN_PROGRESS")
    set_status(client, admin, order_id, "COMPLETED")
    assert calls == []


def test_staff_queue_includes_the_service_payload(client):
    staff = login(client, "operator")
    create_topup(client, "k-payload")
    [order] = client.get("/api/v1/admin/orders", headers=staff).json()
    assert order["payload"]["operator_name"] == "Claro"
    assert order["payload"]["amount_cop"] == 15000
    assert order["amount_cop"] == 15000
