"""specs/print-jobs."""

import io
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import urlsplit

from helpers import create_print_job, login, pdf_bytes, run, set_status, upload
from pypdf import PdfReader, PdfWriter
from sqlalchemy import update

from commerce.config import settings
from commerce.modules.printing.models import PrintUpload
from commerce.modules.printing.service import purge_expired_uploads, signed_download_url


def test_disguised_file_rejected(client):
    res = upload(client, b"MZ\x90\x00 this is an executable", filename="tarea.pdf")
    assert res.status_code == 415
    assert res.json()["error"]["code"] == "unsupported_media_type"


def test_pdf_pages_counted(client):
    res = upload(client, pdf_bytes(12))
    assert res.status_code == 200
    assert res.json() == {"upload_id": res.json()["upload_id"], "kind": "pdf", "pages": 12}


def test_damaged_pdf_is_accepted_and_priced_at_the_counter(client):
    """A PDF the server cannot read used to crash the upload with a plain-text 500, which the
    page showed as a JSON parse error. It is accepted now, with the price to confirm."""
    damaged = b"%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"
    res = upload(client, damaged)
    assert res.status_code == 200, res.text
    assert res.json()["kind"] == "pdf" and res.json()["pages"] is None
    order = create_print_job(client, "k-damaged", res.json()["upload_id"])
    assert order.status_code == 201, order.text


def test_password_locked_pdf_is_accepted(client):
    writer = PdfWriter(clone_from=PdfReader(io.BytesIO(pdf_bytes(3))))
    writer.encrypt(user_password="clave", owner_password="clave")
    buf = io.BytesIO()
    writer.write(buf)
    res = upload(client, buf.getvalue())
    assert res.status_code == 200, res.text
    assert res.json()["pages"] is None


def test_pdf_with_bytes_before_the_header(client):
    res = upload(client, b"\r\n\x00junk" + pdf_bytes(2))
    assert res.status_code == 200, res.text
    assert res.json()["pages"] == 2


def test_upload_errors_speak_spanish(client):
    res = upload(client, b"not a document at all", filename="tarea.doc")
    assert res.status_code == 415
    assert "PDF" in res.json()["error"]["message"] and "WhatsApp" in res.json()["error"]["message"]


def test_pdf_priced(client):
    upload_id = upload(client, pdf_bytes(12)).json()["upload_id"]
    quote = client.post(
        "/api/v1/print-jobs/quote",
        json={
            "files": [
                {
                    "upload_id": upload_id,
                    "copies": 2,
                    "page_range": "1-10",
                    "color": False,
                    "size": "carta",
                }
            ]
        },
    ).json()
    assert quote["files"][0]["printed_pages"] == 10
    assert quote["total"] == 6000
    assert quote["estimated"] is False


def test_page_range_out_of_bounds(client):
    upload_id = upload(client, pdf_bytes(3)).json()["upload_id"]
    res = client.post(
        "/api/v1/print-jobs/quote",
        json={"files": [{"upload_id": upload_id, "page_range": "2-9"}]},
    )
    assert res.status_code == 422
    assert res.json()["error"]["field"] == "page_range"


def test_delivery_requires_the_code(client):
    staff = login(client, "operator")
    upload_id = upload(client, pdf_bytes(2)).json()["upload_id"]
    created = create_print_job(client, "k-pickup", upload_id).json()
    assert len(created["pickup_code"]) == 4
    order_id = created["order_id"]
    set_status(client, staff, order_id, "IN_PROGRESS")
    set_status(client, staff, order_id, "READY_FOR_PICKUP")
    wrong = "0000" if created["pickup_code"] != "0000" else "1111"
    res = set_status(client, staff, order_id, "DELIVERED", pickup_code=wrong)
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "pickup_code_mismatch"
    ok = set_status(client, staff, order_id, "DELIVERED", pickup_code=created["pickup_code"])
    assert ok.status_code == 200


def test_signed_download(client):
    data = pdf_bytes(1)
    upload_id = upload(client, data).json()["upload_id"]
    url = urlsplit(run(lambda s: signed_download_url(upload_id)))
    assert client.get(f"{url.path}?{url.query}").content == data
    tampered = url.query.replace("sig=", "sig=0")
    assert client.get(f"{url.path}?{tampered}").status_code in (401, 403)


def test_purge(client):
    upload_id = upload(client, pdf_bytes(1)).json()["upload_id"]
    stored = list(Path(settings.upload_dir).rglob(f"{upload_id}*"))
    assert stored
    old = datetime.now(UTC) - timedelta(days=8)

    async def backdate(session):
        await session.execute(
            update(PrintUpload).where(PrintUpload.id == upload_id).values(created_at=old)
        )
        await session.commit()

    run(backdate)
    assert run(lambda s: purge_expired_uploads(s, 7)) == 1
    assert not any(p.exists() for p in stored)
    assert run(lambda s: s.get(PrintUpload, upload_id)).purged_at is not None


def test_print_order_without_phone(client):
    """The phone is optional for prints: the order goes through, just without notices."""
    upload_id = upload(client, pdf_bytes(1)).json()["upload_id"]
    res = client.post(
        "/api/v1/print-jobs",
        json={
            "files": [{"upload_id": upload_id, "copies": 1}],
            "payment_method": "store",
            "customer_name": "Ana",
            "customer_phone": None,
        },
        headers={"Idempotency-Key": "k-no-phone"},
    )
    assert res.status_code == 201, res.text
    assert res.json()["tracking_code"]


def test_two_orders_get_two_tracking_codes(client):
    """Same phone, same price, new key: two different orders with two different codes."""
    upload_id = upload(client, pdf_bytes(1)).json()["upload_id"]
    first = create_print_job(client, "k-a", upload_id).json()
    upload_id = upload(client, pdf_bytes(1)).json()["upload_id"]
    second = create_print_job(client, "k-b", upload_id).json()
    assert first["order_id"] != second["order_id"]
    assert first["tracking_code"] != second["tracking_code"]
