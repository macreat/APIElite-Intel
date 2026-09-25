"""Tracks the single outbound agent WebSocket connection.

Only one active connection per device is kept; a fresh `hello` replaces the
old socket, matching the agent-channel spec.
"""

from dataclasses import dataclass

from fastapi import WebSocket


@dataclass
class Connection:
    device_id: str
    websocket: WebSocket


class AgentHub:
    def __init__(self) -> None:
        self._connections: dict[str, Connection] = {}

    async def connect(self, device_id: str, websocket: WebSocket) -> None:
        old = self._connections.get(device_id)
        if old is not None and old.websocket is not websocket:
            try:
                await old.websocket.close(code=4409)
            except Exception:
                pass
        self._connections[device_id] = Connection(device_id=device_id, websocket=websocket)

    def disconnect(self, device_id: str, websocket: WebSocket) -> None:
        current = self._connections.get(device_id)
        if current is not None and current.websocket is websocket:
            del self._connections[device_id]

    def is_online(self, device_id: str | None = None) -> bool:
        if device_id is not None:
            return device_id in self._connections
        return len(self._connections) > 0

    def online_device_id(self) -> str | None:
        if not self._connections:
            return None
        return next(iter(self._connections))

    async def send(self, device_id: str, message: dict) -> bool:
        conn = self._connections.get(device_id)
        if conn is None:
            return False
        await conn.websocket.send_json(message)
        return True

    async def send_to_online(self, message: dict) -> bool:
        device_id = self.online_device_id()
        if device_id is None:
            return False
        return await self.send(device_id, message)

    def clear(self) -> None:
        self._connections.clear()


hub = AgentHub()
