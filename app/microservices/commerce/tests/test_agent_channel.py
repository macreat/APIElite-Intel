"""specs/agent-channel."""

from datetime import UTC, datetime, timedelta

import pytest
from helpers import agent_hello, create_topup, login, run
from sqlalchemy import update
from starlette.websockets import WebSocketDisconnect

from commerce.modules.agent.models import AgentDevice
from commerce.modules.orders.service import get_order


def test_revoked_device(client):
    admin = login(client)
    issued = client.post("/api/v1/admin/agent-devices", json={"name": "PC 2"}, headers=admin).json()
    client.delete(f"/api/v1/admin/agent-devices/{issued['id']}", headers=admin)
    with client.websocket_connect("/agent/ws") as ws:
        ws.send_json({"type": "hello", "token": issued["token"]})
        with pytest.raises(WebSocketDisconnect) as closed:
            ws.receive_json()
    assert closed.value.code == 4401


def test_unknown_token_rejected(client):
    with client.websocket_connect("/agent/ws") as ws:
        ws.send_json({"type": "hello", "token": "nope"})
        with pytest.raises(WebSocketDisconnect) as closed:
            ws.receive_json()
    assert closed.value.code == 4401


def test_device_tokens_are_stored_hashed(client):
    admin = login(client)
    issued = client.post("/api/v1/admin/agent-devices", json={"name": "PC 3"}, headers=admin).json()
    device = run(lambda s: s.get(AgentDevice, issued["id"]))
    assert issued["token"] not in (device.token_hash or "")


def test_offline_then_reconnect(client):
    first = create_topup(client, "k-off-1").json()["order_id"]
    second = create_topup(client, "k-off-2", phone="3109876543").json()["order_id"]
    with client.websocket_connect("/agent/ws") as ws:
        agent_hello(ws)
        frames = [ws.receive_json(), ws.receive_json()]
        assert [f["order_id"] for f in frames] == [first, second]
        for frame in frames:
            ws.send_json(
                {
                    "type": "order.ack",
                    "order_id": frame["order_id"],
                    "idempotency_key": frame["idempotency_key"],
                }
            )
            ws.send_json(
                {
                    "type": "order.ack",
                    "order_id": frame["order_id"],
                    "idempotency_key": frame["idempotency_key"],
                }
            )
        ws.send_json({"type": "heartbeat", "at": datetime.now(UTC).isoformat()})
        # Frames are handled in order: an answered probe proves the acks above were applied.
        ws.send_json({"type": "probe"})
        assert ws.receive_json()["code"] == "unknown_type"
    for order_id in (first, second):
        order = run(lambda s, oid=order_id: get_order(s, oid))
        assert order.status == "IN_PROGRESS"
        assert [e.to_status for e in order.events].count("IN_PROGRESS") == 1


def test_result_while_offline_is_applied_once(client):
    order_id = create_topup(client, "k-res").json()["order_id"]
    result = {
        "type": "order.result",
        "result_id": "res-1",
        "order_id": order_id,
        "status": "COMPLETED",
        "operator_confirmed": True,
    }
    with client.websocket_connect("/agent/ws") as ws:
        agent_hello(ws)
        frame = ws.receive_json()
        ws.send_json(
            {"type": "order.ack", "order_id": order_id, "idempotency_key": frame["idempotency_key"]}
        )
        ws.send_json(result)
        assert ws.receive_json()["type"] == "order.result.accepted"
    # The agent reconnects and flushes the same result from its outbox.
    with client.websocket_connect("/agent/ws") as ws:
        agent_hello(ws)
        ws.send_json(result)
        assert ws.receive_json() == {
            "type": "order.result.accepted",
            "result_id": "res-1",
            "order_id": order_id,
        }
    order = run(lambda s: get_order(s, order_id))
    assert order.status == "COMPLETED"
    assert [e.to_status for e in order.events].count("COMPLETED") == 1


def test_offline_detection(client):
    staff = login(client, "operator")
    with client.websocket_connect("/agent/ws") as ws:
        agent_hello(ws)
        assert client.get("/api/v1/admin/agent", headers=staff).json()["online"] is True
    stale = datetime.now(UTC) - timedelta(seconds=50)

    async def age(session):
        await session.execute(update(AgentDevice).values(last_seen_at=stale))
        await session.commit()

    run(age)
    status = client.get("/api/v1/admin/agent", headers=staff).json()
    assert status["online"] is False
    assert status["last_seen_at"] is not None
