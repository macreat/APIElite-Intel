"""Test harness: the real app, its real lifespan and wiring, on a fresh SQLite file per test.

Subscribers and the agent channel open their own sessions from the global
engine, so tests must use that same engine instead of overriding sessions.
"""

import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ROOT.parents[2]
sys.path.insert(0, str(ROOT))

_TMP = Path(tempfile.mkdtemp(prefix="elite-commerce-tests-"))
DB_FILE = _TMP / "test.db"

os.environ.update(
    {
        "DATABASE_URL": f"sqlite+aiosqlite:///{DB_FILE}",
        "JWT_SECRET": "test-jwt-secret",
        "SIGNING_SECRET": "test-signing-secret",
        "WEBHOOK_SECRET": "test-webhook-secret",
        "ADMIN_EMAIL": "admin@elite.local",
        "ADMIN_PASSWORD": "admin1234",
        "OPERATOR_EMAIL": "operador@elite.local",
        "OPERATOR_PASSWORD": "operador1234",
        "AGENT_BOOTSTRAP_TOKEN": "bootstrap-token",
        "PUBLIC_BASE_URL": "http://testserver",
        "UPLOAD_DIR": str(_TMP / "uploads"),
        "OTP_DEV_ECHO": "true",
        "SEED_CATALOG_FILE": str(REPO_ROOT / "data" / "seed_catalog.json"),
        "SEED_TOPUPS_FILE": str(REPO_ROOT / "data" / "seed_topups.json"),
        "SEED_PRINT_RATES_FILE": str(REPO_ROOT / "data" / "seed_print_rates.json"),
        "SEED_BEMOVIL_FILE": str(REPO_ROOT / "data" / "seed_bemovil.json"),
        # Off by default: tests that need the QR set it themselves.
        "SEED_PAYMENT_QR_FILE": "",
        "MEDIA_DIR": str(_TMP / "media"),
        "ELITE_CONNECTOR_URL": "",
        "ENABLE_BACKGROUND_SWEEPS": "false",
        # Most flows are tested below the prepayment threshold; test_prepayment.py sets it to 10k.
        "PREPAY_THRESHOLD_COP": "100000000",
    }
)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from commerce.main import app  # noqa: E402
from commerce.modules.agent.hub import hub  # noqa: E402
from commerce.ratelimit import limiter  # noqa: E402


@pytest.fixture
def client():
    DB_FILE.unlink(missing_ok=True)
    hub.clear()
    limiter.clear()
    with TestClient(app) as test_client:
        yield test_client
    hub.clear()
