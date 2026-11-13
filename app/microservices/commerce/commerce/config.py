from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration, read from the environment or a local .env file."""

    database_url: str = "postgresql+asyncpg://elite:elite@postgres:5432/elite"

    jwt_secret: str = "change-me-jwt"
    signing_secret: str = "change-me-signing"
    webhook_secret: str = "change-me-webhook"

    admin_email: str = "admin@elite.local"
    admin_password: str = "admin1234"
    operator_email: str = "operador@elite.local"
    operator_password: str = "operador1234"
    agent_bootstrap_token: str = ""

    public_base_url: str = "http://localhost:3300"
    upload_dir: str = "/data/uploads"
    retention_days: int = 7
    payment_expiry_minutes: int = 30
    otp_dev_echo: bool = True
    # Off in production until a real gateway (Wompi, Mercado Pago) replaces the sandbox:
    # the sandbox lets anyone approve their own payment.
    online_payments_enabled: bool = True
    # Business days (daily report) follow the store's clock, not UTC.
    store_timezone: str = "America/Bogota"

    # Public WhatsApp number of the store (optional contact channel), digits with country code.
    store_whatsapp: str | None = None

    cors_origins: str = "http://localhost:3300,http://localhost:5173"

    seed_catalog_file: str = "/data/seed_catalog.json"
    seed_topups_file: str = "/data/seed_topups.json"
    seed_print_rates_file: str = "/data/seed_print_rates.json"

    elite_connector_url: str = ""
    elite_connector_token: str = ""
    elite_category_topup: int = 1
    elite_category_print: int = 3
    elite_category_catalog: int = 5

    payment_expiry_sweep_interval_s: int = 60
    file_retention_sweep_interval_s: int = 3600
    agent_resend_sweep_interval_s: int = 30
    enable_background_sweeps: bool = True

    access_token_minutes: int = 15
    refresh_token_days: int = 30
    agent_heartbeat_interval_s: int = 15
    agent_offline_after_s: int = 45

    model_config = SettingsConfigDict(env_file=".env", env_prefix="", extra="ignore")

    @field_validator("store_whatsapp", mode="before")
    @classmethod
    def _normalize_whatsapp(cls, value: object) -> str | None:
        if value is None:
            return None
        digits = "".join(ch for ch in str(value) if ch.isdigit())
        if not digits:
            return None
        if not 10 <= len(digits) <= 15:
            raise ValueError(
                "STORE_WHATSAPP must have between 10 and 15 digits including the country code "
                f"(for example 573001234567), got {len(digits)}"
            )
        return digits

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
