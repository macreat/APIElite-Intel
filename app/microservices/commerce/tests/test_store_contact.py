"""Public store contact: the WhatsApp number is normalized, optional and validated at startup."""

import pytest
from pydantic import ValidationError

from commerce.config import Settings, settings


def test_contact_is_null_when_unset(client, monkeypatch):
    monkeypatch.setattr(settings, "store_whatsapp", None)
    response = client.get("/api/v1/store/contact")
    assert response.status_code == 200
    assert response.json() == {"whatsapp": None}


def test_contact_returns_configured_digits(client, monkeypatch):
    monkeypatch.setattr(settings, "store_whatsapp", "573001234567")
    assert client.get("/api/v1/store/contact").json() == {"whatsapp": "573001234567"}


@pytest.mark.parametrize("raw", ["+57 300 123 4567", "57-300-123-4567", " (57) 3001234567 "])
def test_setting_keeps_digits_only(raw):
    assert Settings(store_whatsapp=raw).store_whatsapp == "573001234567"


@pytest.mark.parametrize("raw", ["", "   ", "+"])
def test_empty_value_means_unset(raw):
    assert Settings(store_whatsapp=raw).store_whatsapp is None


@pytest.mark.parametrize("raw", ["300123456", "1234567890123456", "abc12"])
def test_invalid_length_is_rejected_at_startup(raw):
    with pytest.raises(ValidationError, match="STORE_WHATSAPP"):
        Settings(store_whatsapp=raw)
