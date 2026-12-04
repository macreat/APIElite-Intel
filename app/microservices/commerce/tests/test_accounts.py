"""Customer accounts: registration with consent, password login, lockout and refresh rotation."""

import pytest
from helpers import create_topup, login

from commerce.config import settings
from commerce.ratelimit import limiter

STRONG = "Papeleria-Aurora-77"


@pytest.fixture(autouse=True)
def _fresh_limits():
    limiter.clear()
    yield
    limiter.clear()


def register(client, **overrides):
    body = {
        "name": "Mateo Prueba",
        "phone": "324 571 0972",
        "email": "Mateo@Example.com",
        "password": STRONG,
        "accepts_offers": True,
        "accepts_privacy": True,
        **overrides,
    }
    return client.post("/api/v1/auth/register", json=body)


def bearer(tokens: dict) -> dict:
    return {"Authorization": f"Bearer {tokens['access_token']}"}


def test_register_creates_customer_with_consent(client):
    res = register(client)
    assert res.status_code == 201, res.text
    user = res.json()["user"]
    assert user["role"] == "customer"
    assert user["phone"] == "3245710972"
    assert user["email"] == "mateo@example.com"
    assert user["accepts_offers"] is True
    me = client.get("/api/v1/auth/me", headers=bearer(res.json())).json()
    assert me["name"] == "Mateo Prueba"


def test_register_requires_privacy_acceptance(client):
    res = register(client, accepts_privacy=False)
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "privacy_required"


@pytest.mark.parametrize(
    "password",
    ["corta", "1234567890", "aaaaaaaaaaaa", "mateo-prueba-2026", "x" * 73],
)
def test_weak_passwords_are_rejected(client, password):
    res = register(client, password=password)
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "weak_password"


def test_duplicate_account_is_rejected(client):
    assert register(client).status_code == 201
    assert register(client, email="otro@example.com").status_code == 409
    assert register(client, phone="3001112233").status_code == 409


def test_login_with_email_or_phone_and_generic_errors(client):
    register(client)
    by_email = client.post(
        "/api/v1/auth/login", json={"identifier": "mateo@example.com", "password": STRONG}
    )
    by_phone = client.post(
        "/api/v1/auth/login", json={"identifier": "+57 324 571 0972", "password": STRONG}
    )
    assert by_email.status_code == 200 and by_phone.status_code == 200
    wrong = client.post(
        "/api/v1/auth/login", json={"identifier": "mateo@example.com", "password": "nope-nope-1"}
    )
    unknown = client.post(
        "/api/v1/auth/login", json={"identifier": "nadie@example.com", "password": STRONG}
    )
    # Same answer whether the account exists or not: no account enumeration.
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()


def test_lockout_after_repeated_failures(client):
    register(client)
    for _ in range(settings.login_max_failures):
        client.post(
            "/api/v1/auth/login", json={"identifier": "3245710972", "password": "wrong-pass-123"}
        )
    locked = client.post(
        "/api/v1/auth/login", json={"identifier": "3245710972", "password": STRONG}
    )
    assert locked.status_code == 423
    assert locked.json()["error"]["code"] == "account_locked"


def test_rate_limit_on_login(client):
    for _ in range(settings.auth_rate_limit_per_minute):
        client.post("/api/v1/auth/login", json={"identifier": "x@y.co", "password": "whatever-1"})
    res = client.post("/api/v1/auth/login", json={"identifier": "x@y.co", "password": "whatever-1"})
    assert res.status_code == 429


def test_refresh_rotates_and_detects_reuse(client):
    tokens = register(client).json()
    first = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert first.status_code == 200
    rotated = first.json()["refresh_token"]
    assert rotated != tokens["refresh_token"]
    # The old token comes back: treated as theft, the whole family is revoked.
    replay = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert replay.status_code == 401
    after = client.post("/api/v1/auth/refresh", json={"refresh_token": rotated})
    assert after.status_code == 401


def test_logout_revokes_the_session(client):
    tokens = register(client).json()
    assert (
        client.post(
            "/api/v1/auth/logout", json={"refresh_token": tokens["refresh_token"]}
        ).status_code
        == 204
    )
    res = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert res.status_code == 401


def test_profile_update_and_offer_opt_out(client):
    tokens = register(client).json()
    res = client.patch(
        "/api/v1/auth/me", json={"accepts_offers": False, "name": "Mateo A"}, headers=bearer(tokens)
    )
    assert res.status_code == 200
    assert res.json()["accepts_offers"] is False and res.json()["name"] == "Mateo A"


def test_password_change_requires_current_password(client):
    tokens = register(client).json()
    bad = client.post(
        "/api/v1/auth/password",
        json={"current_password": "wrong-pass-1", "new_password": "Otra-Clave-Segura-9"},
        headers=bearer(tokens),
    )
    assert bad.status_code == 401
    ok = client.post(
        "/api/v1/auth/password",
        json={"current_password": STRONG, "new_password": "Otra-Clave-Segura-9"},
        headers=bearer(tokens),
    )
    assert ok.status_code == 204
    # Changing the password signs out the other sessions.
    res = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert res.status_code == 401


def test_customers_cannot_reach_the_console(client):
    tokens = register(client).json()
    assert client.get("/api/v1/admin/orders", headers=bearer(tokens)).status_code == 403


def test_orders_of_a_signed_in_customer_are_linked(client):
    tokens = register(client).json()
    res = client.post(
        "/api/v1/topups",
        json={
            "operator": "claro",
            "phone": "3245710972",
            "plan_id": "claro-rec-10k",
            "payment_method": "store",
        },
        headers={"Idempotency-Key": "k-mine", **bearer(tokens)},
    )
    assert res.status_code == 201, res.text
    mine = client.get("/api/v1/orders/me", headers=bearer(tokens)).json()
    assert [o["tracking_code"] for o in mine] == [res.json()["tracking_code"]]
    # A guest order is not linked to anyone.
    create_topup(client, "k-guest")
    assert len(client.get("/api/v1/orders/me", headers=bearer(tokens)).json()) == 1


def test_admin_lists_customers_and_exports_only_consenting(client):
    register(client)
    register(client, phone="3001112233", email="sin@ofertas.co", accepts_offers=False)
    admin = login(client)
    customers = client.get("/api/v1/admin/customers", headers=admin).json()
    assert {c["email"] for c in customers} == {"mateo@example.com", "sin@ofertas.co"}
    csv_text = client.get("/api/v1/admin/customers/offers.csv", headers=admin).text
    assert "mateo@example.com" in csv_text and "sin@ofertas.co" not in csv_text
