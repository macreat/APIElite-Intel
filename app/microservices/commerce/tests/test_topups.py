"""specs/topups."""

from helpers import agent_hello, create_topup, login, run

from commerce.modules.orders.service import get_order


def test_plans_per_operator(client):
    admin = login(client)
    plans = client.get("/api/v1/topups/operators/claro/plans").json()
    # Six recharge amounts plus the 21 Claro packages Bemóvil lists, at Bemóvil prices.
    assert len(plans) == 27
    assert not any(p["reference"] for p in plans)
    assert {p["kind"] for p in plans} == {"recarga", "paquete"}
    package = next(p for p in plans if p["id"] == "claro-paq-14-6d-9k")
    assert package["data_gb"] == 1.4 and package["amount_cop"] == 9000
    assert package["description"] == "Minutos y SMS ilimitados"
    assert client.delete(f"/api/v1/admin/plans/{plans[0]['id']}", headers=admin).status_code == 200
    assert len(client.get("/api/v1/topups/operators/claro/plans").json()) == 26


def test_operators_listed(client):
    names = [o["name"] for o in client.get("/api/v1/topups/operators").json()]
    assert names == ["Claro", "ETB", "Movistar", "Móvil Éxito", "Tigo", "Virgin Mobile", "WOM"]


def test_normalized_number_accepted(client):
    res = create_topup(client, "k-norm", phone="+57 300 123 4567")
    assert res.status_code == 201
    order = run(lambda s: get_order(s, res.json()["order_id"]))
    assert order.customer_phone == "3001234567"


def test_invalid_number_rejected(client):
    res = create_topup(client, "k-bad", phone="2001234567")
    assert res.status_code == 422
    assert "phone" in res.text


def test_pay_in_store_dispatches_to_agent(client):
    with client.websocket_connect("/agent/ws") as ws:
        assert agent_hello(ws)["type"] == "welcome"
        created = create_topup(client, "k-store").json()
        assert created["status"] == "PENDING_OPERATOR"
        frame = ws.receive_json()
        assert frame["type"] == "order.dispatch"
        assert frame["order_id"] == created["order_id"]
        assert frame["payload"]["phone"] == "3001234567"
        assert frame["payload"]["amount_cop"] == 15000
        assert frame["idempotency_key"] == "k-store"


def test_agent_cannot_self_complete(client):
    with client.websocket_connect("/agent/ws") as ws:
        agent_hello(ws)
        order_id = create_topup(client, "k-self").json()["order_id"]
        ws.receive_json()
        ws.send_json({"type": "order.ack", "order_id": order_id, "idempotency_key": "k-self"})
        ws.send_json(
            {
                "type": "order.result",
                "result_id": "r-self",
                "order_id": order_id,
                "status": "COMPLETED",
            }
        )
        error = ws.receive_json()
        assert error["type"] == "error"
        assert error["code"] == "operator_confirmation_required"
    assert run(lambda s: get_order(s, order_id)).status == "IN_PROGRESS"
    assert login(client)  # the app is still healthy after the rejected frame


def test_admin_creates_and_edits_plans(client):
    admin = login(client)
    res = client.post(
        "/api/v1/admin/plans",
        json={
            "operator_id": "tigo",
            "name": "Paquete 3 días",
            "kind": "paquete",
            "amount_cop": 8000,
        },
        headers=admin,
    )
    assert res.status_code == 201
    plan = res.json()
    assert plan["id"] == "tigo-paquete-3-dias" and plan["active"] and not plan["reference"]
    bad = client.post(
        "/api/v1/admin/plans",
        json={
            "operator_id": "tigo",
            "name": "x",
            "kind": "otro",
            "amount_cop": 1,
            "is_admin": True,
        },
        headers=admin,
    )
    assert bad.status_code == 422
    edited = client.patch(
        f"/api/v1/admin/plans/{plan['id']}", json={"amount_cop": 9000}, headers=admin
    )
    assert edited.json()["amount_cop"] == 9000
    assert plan["id"] in [p["id"] for p in client.get("/api/v1/topups/operators/tigo/plans").json()]


def test_admin_sets_a_real_print_rate(client):
    admin = login(client)
    res = client.patch("/api/v1/admin/print-rates/bw_carta", json={"price_cop": 250}, headers=admin)
    assert res.status_code == 200
    assert res.json() == {"key": "bw_carta", "price_cop": 250, "reference": False}
