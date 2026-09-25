from pydantic import BaseModel, Field


class OtpRequest(BaseModel):
    phone: str


class OtpResponse(BaseModel):
    sent: bool
    dev_code: str | None = None


class VerifyRequest(BaseModel):
    phone: str
    code: str


class LoginRequest(BaseModel):
    # Staff accounts may live on internal domains such as `elite.local`, which
    # strict email validators reject, so only the shape is checked here.
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+$", max_length=200)
    password: str


class RefreshRequest(BaseModel):
    refresh_token: str


class UserOut(BaseModel):
    id: str
    role: str
    email: str | None = None
    phone: str | None = None
    name: str | None = None

    model_config = {"from_attributes": True}


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    user: UserOut
