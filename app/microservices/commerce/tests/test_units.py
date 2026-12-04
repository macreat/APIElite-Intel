"""Pure units: state table, phones, page ranges, signatures, codes."""

import pytest

from commerce.errors import ApiError
from commerce.modules.orders.service import SERVICE_ONLY_TERMINALS, TRANSITIONS
from commerce.modules.printing.pages import count_printed_pages, detect_kind, parse_page_range
from commerce.phone import normalize_phone
from commerce.security import (
    generate_pickup_code,
    generate_tracking_code,
    sign_path,
    sign_webhook_body,
    verify_signed_path,
    verify_webhook_signature,
)


def test_state_table_matches_spec():
    assert TRANSITIONS["AWAITING_PAYMENT"] == {"PENDING_OPERATOR", "CANCELLED"}
    assert TRANSITIONS["IN_PROGRESS"] == {"COMPLETED", "READY_FOR_PICKUP", "FAILED"}
    assert TRANSITIONS["FAILED"] == {"REFUNDED"}
    for terminal in ("COMPLETED", "DELIVERED", "REFUNDED", "CANCELLED"):
        assert TRANSITIONS[terminal] == set()
    assert SERVICE_ONLY_TERMINALS == {
        "COMPLETED": {"topup", "bemovil"},
        "READY_FOR_PICKUP": {"print", "catalog"},
    }


@pytest.mark.parametrize("raw", ["3001234567", "+57 300 123 4567", "300-123-4567", "573001234567"])
def test_phone_normalization(raw):
    assert normalize_phone(raw) == "3001234567"


@pytest.mark.parametrize("raw", ["2001234567", "30012345", "30012345678", "abc"])
def test_phone_rejected(raw):
    with pytest.raises(ApiError):
        normalize_phone(raw)


def test_page_ranges():
    assert parse_page_range("1-3,5", 10) == [1, 2, 3, 5]
    assert parse_page_range("", 3) == [1, 2, 3]
    assert count_printed_pages("2-4", 12) == 3
    with pytest.raises(ApiError):
        parse_page_range("4-2", 10)
    with pytest.raises(ApiError):
        parse_page_range("1-99", 10)


def test_magic_bytes():
    assert detect_kind(b"%PDF-1.7") == "pdf"
    assert detect_kind(b"\x89PNG\r\n\x1a\n") == "png"
    assert detect_kind(b"\xff\xd8\xff\xe0") == "jpg"
    assert detect_kind(b"MZ\x90") is None


def test_signed_paths():
    sig, exp = sign_path("/api/v1/agent/files/u1", 60)
    assert verify_signed_path("/api/v1/agent/files/u1", exp, sig)
    assert not verify_signed_path("/api/v1/agent/files/u2", exp, sig)
    expired_sig, expired = sign_path("/x", -1)
    assert not verify_signed_path("/x", expired, expired_sig)


def test_webhook_signature():
    body = b'{"a":1}'
    assert verify_webhook_signature(body, f"sha256={sign_webhook_body(body)}")
    assert not verify_webhook_signature(body, "sha256=00")
    assert not verify_webhook_signature(body, None)


def test_codes():
    for _ in range(200):
        code = generate_tracking_code()
        assert len(code) == 6 and not set(code) & set("0O1I")
        pickup = generate_pickup_code()
        assert len(pickup) == 4 and pickup.isdigit()


def test_token_tolerates_small_clock_steps(monkeypatch):
    import time

    import jwt as pyjwt

    from commerce.config import settings
    from commerce.security import decode_token

    ahead = int(time.time()) + 5  # issued by a clock 5 s ahead of ours
    token = pyjwt.encode(
        {"sub": "u", "role": "admin", "type": "access", "iat": ahead, "exp": ahead + 900},
        settings.jwt_secret,
        algorithm="HS256",
    )
    assert decode_token(token)["sub"] == "u"
