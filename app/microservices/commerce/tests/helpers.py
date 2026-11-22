import asyncio
import io
from urllib.parse import urlsplit

from pypdf import PdfWriter

from commerce.db import AsyncSessionLocal, engine

BOOTSTRAP_TOKEN = "bootstrap-token"


def run(fn):
    """Run `fn(session)` against the app database from a synchronous test."""

    async def _inner():
        try:
            async with AsyncSessionLocal() as session:
                return await fn(session)
        finally:
            # Close every aiosqlite worker before asyncio.run() closes this loop.
            await engine.dispose()

    return asyncio.run(_inner())


def login(client, role: str = "admin") -> dict:
    creds = {
        "admin": ("admin@elite.local", "admin1234"),
        "operator": ("operador@elite.local", "operador1234"),
    }[role]
    res = client.post("/api/v1/auth/login", json={"email": creds[0], "password": creds[1]})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def create_topup(
    client,
    key: str,
    *,
    pay: str = "store",
    phone: str = "3001234567",
    plan: str = "claro-paq-10-7d-15k",
    operator: str = "claro",
):
    return client.post(
        "/api/v1/topups",
        json={"operator": operator, "phone": phone, "plan_id": plan, "payment_method": pay},
        headers={"Idempotency-Key": key},
    )


def pdf_bytes(pages: int) -> bytes:
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=612, height=792)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def upload(client, data: bytes, filename: str = "tarea.pdf", content_type: str = "application/pdf"):
    slot = client.post(
        "/api/v1/print-jobs/uploads",
        json={"filename": filename, "content_type": content_type, "size_bytes": len(data)},
    )
    assert slot.status_code == 200, slot.text
    url = urlsplit(slot.json()["upload_url"])
    return client.put(f"{url.path}?{url.query}", content=data)


def create_print_job(client, key: str, upload_id: str, **options):
    file_opts = {"upload_id": upload_id, "copies": 1, **options}
    return client.post(
        "/api/v1/print-jobs",
        json={
            "files": [file_opts],
            "payment_method": "store",
            "customer_name": "Ana",
            "customer_phone": "3001234567",
        },
        headers={"Idempotency-Key": key},
    )


def set_status(client, headers, order_id: str, status: str, **extra):
    return client.patch(
        f"/api/v1/admin/orders/{order_id}", json={"status": status, **extra}, headers=headers
    )


def agent_hello(ws, token: str = BOOTSTRAP_TOKEN) -> dict:
    ws.send_json({"type": "hello", "token": token, "agent_version": "test"})
    return ws.receive_json()
