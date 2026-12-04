"""The store's payment QR ships with the repo and reaches the transfer instructions."""

from pathlib import Path

import pytest

from commerce.config import settings
from commerce.modules.site.service import qr_url
from commerce.seed import seed_payment_qr

REPO_QR = Path(__file__).resolve().parents[4] / "data" / "seed_payment_qr.jpg"


@pytest.fixture
def media(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "media_dir", str(tmp_path))
    monkeypatch.setattr(settings, "seed_payment_qr_file", str(REPO_QR))
    return tmp_path


def test_the_repo_qr_is_a_jpeg():
    assert REPO_QR.read_bytes()[:3] == b"\xff\xd8\xff"


def test_first_start_publishes_the_qr(media):
    seed_payment_qr()
    assert (media / "qr.jpg").read_bytes() == REPO_QR.read_bytes()
    assert qr_url().startswith("/api/v1/store/media/qr.jpg?v=")


def test_a_qr_from_the_console_is_never_overwritten(media):
    (media / "qr.png").write_bytes(b"\x89PNG console")
    seed_payment_qr()
    assert not (media / "qr.jpg").exists()
    assert qr_url().startswith("/api/v1/store/media/qr.png")


def test_a_removed_qr_does_not_come_back_on_restart(media):
    seed_payment_qr()
    (media / "qr.jpg").unlink()  # removed from Ajustes
    seed_payment_qr()
    assert qr_url() is None
