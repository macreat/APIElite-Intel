from datetime import datetime

from pydantic import BaseModel, Field, field_validator

EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"


class OtpRequest(BaseModel):
    phone: str


class OtpResponse(BaseModel):
    sent: bool
    # How the code travels: "whatsapp", "sms", or null when no channel is connected.
    channel: str | None = None
    dev_code: str | None = None


class VerifyRequest(BaseModel):
    phone: str
    code: str


class LoginRequest(BaseModel):
    """Email (staff and customers) or Colombian mobile (customers) plus password.

    `email` stays as an alias so existing clients keep working. Staff accounts may live on
    internal domains such as `elite.local`, so only the shape of an email is checked.
    """

    identifier: str | None = Field(default=None, max_length=200)
    email: str | None = Field(default=None, max_length=200)
    password: str = Field(max_length=128)

    @property
    def login_id(self) -> str:
        return (self.identifier or self.email or "").strip()


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(max_length=20)
    email: str = Field(pattern=EMAIL_PATTERN, max_length=200)
    password: str = Field(max_length=128)
    accepts_offers: bool = False
    # The privacy policy must be accepted to create an account (Ley 1581 de 2012).
    accepts_privacy: bool

    @field_validator("name")
    @classmethod
    def _clean_name(cls, value: str) -> str:
        return " ".join(value.split())

    @field_validator("email")
    @classmethod
    def _lower_email(cls, value: str) -> str:
        return value.strip().lower()


class RefreshRequest(BaseModel):
    refresh_token: str


class LogoutRequest(BaseModel):
    refresh_token: str | None = None


class ProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    email: str | None = Field(default=None, pattern=EMAIL_PATTERN, max_length=200)
    accepts_offers: bool | None = None


class PasswordChange(BaseModel):
    current_password: str = Field(max_length=128)
    new_password: str = Field(max_length=128)


class UserOut(BaseModel):
    id: str
    role: str
    email: str | None = None
    phone: str | None = None
    name: str | None = None
    accepts_offers: bool = False
    created_at: datetime | None = None

    model_config = {"from_attributes": True}


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    user: UserOut
