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
    # Where the WhatsApp bot sends staff notifications (confirmed orders, reported transfers).
    # Usually the store's own number, which lands in its "message yourself" chat.
    store_notify_whatsapp: str | None = None

    # Store details shown on the home page and the footer.
    store_address: str = "Cra 32 # 10-48, Barrio La Aurora, Pasto, Nariño"
    store_hours: str = (
        "Lunes a viernes, 8:00 a. m. a 6:00 p. m. · " "Sábados y festivos, 8:00 a. m. a 3:00 p. m."
    )
    store_maps_query: str = "Cra 32 # 10-48, La Aurora, Pasto, Nariño, Colombia"
    # Exact spot from Google Maps, for directions and the local-business data.
    store_lat: float = 1.2144921
    store_lng: float = -77.2873431
    store_maps_url: str = "https://www.google.com/maps/place/Cra.+32+%23+10-48,+Pasto,+Nari%C3%B1o/@1.2144921,-77.2873431,18z"
    # Where the review QR sends people. Until the Google Business profile is verified it is the
    # place on Google Maps; then set it to the profile's "Pedir reseñas" link (g.page/r/.../review).
    store_review_url: str = "https://www.google.com/maps/place/Cra.+32+%23+10-48,+Pasto,+Nari%C3%B1o/@1.2144921,-77.2873431,18z"
    # Landmarks people in Pasto use to find the shop.
    store_references: str = (
        "En diagonal a la Panadería Los Pinos, cerca de la Escuela Normal Superior "
        "y del Parque San Felipe."
    )

    # Bank transfer ("pasarela" of the MVP): the operator confirms each transfer in the console.
    transfer_account: str | None = None
    transfer_bank: str | None = None
    transfer_holder: str | None = None
    transfer_expiry_hours: int = 24
    # From this amount an order is paid before it is prepared: by transfer or QR, in full or
    # with a deposit of `deposit_percent`. Pay-in-store and cash on delivery stay below it.
    prepay_threshold_cop: int = 10_000
    deposit_percent: int = 50

    # WhatsApp bot (app/whatsapp-bot) on the compose network; empty disables the channel.
    whatsapp_bot_url: str = ""
    # How the bot reaches this API to download print files (compose network).
    commerce_internal_url: str = "http://commerce:9302"
    whatsapp_bot_token: str = ""

    # SMS: "none" or "twilio".
    sms_provider: str = "none"
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from: str = ""

    outbox_sweep_interval_s: int = 5
    outbox_max_attempts: int = 6

    # Account security.
    login_max_failures: int = 5
    login_lockout_minutes: int = 15
    auth_rate_limit_per_minute: int = 20

    media_dir: str = "/data/uploads/media"
    seed_bemovil_file: str = "/data/seed_bemovil.json"

    cors_origins: str = "http://localhost:3300,http://localhost:5173"

    seed_catalog_file: str = "/data/seed_catalog.json"
    seed_topups_file: str = "/data/seed_topups.json"
    seed_print_rates_file: str = "/data/seed_print_rates.json"
    # The store's payment QR (Nequi / Bre-B), placed in the media folder on first start.
    seed_payment_qr_file: str = "/data/seed_payment_qr.jpg"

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

    @field_validator("store_whatsapp", "store_notify_whatsapp", mode="before")
    @classmethod
    def _normalize_whatsapp(cls, value: object, info) -> str | None:
        if value is None:
            return None
        digits = "".join(ch for ch in str(value) if ch.isdigit())
        if not digits:
            return None
        if not 10 <= len(digits) <= 15:
            raise ValueError(
                f"{info.field_name.upper()} must have between 10 and 15 digits including the "
                f"country code (for example 573001234567), got {len(digits)}"
            )
        return digits

    @field_validator("transfer_account", "transfer_bank", "transfer_holder", mode="before")
    @classmethod
    def _blank_is_unset(cls, value: object) -> str | None:
        if value is None:
            return None
        text = str(value).strip()
        return text or None

    @field_validator("sms_provider")
    @classmethod
    def _known_sms_provider(cls, value: str) -> str:
        value = (value or "none").strip().lower()
        if value not in ("none", "twilio"):
            raise ValueError("SMS_PROVIDER must be none or twilio")
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
