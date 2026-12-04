"""Delivery channels behind one small interface, so providers can change without touching
the outbox: the WhatsApp bot (app/whatsapp-bot), Twilio SMS and Resend email."""

import logging
import re
from abc import ABC, abstractmethod
from dataclasses import dataclass

import httpx

from ...config import settings

logger = logging.getLogger("commerce.notify.channels")

TIMEOUT = httpx.Timeout(15.0, connect=5.0)


@dataclass
class Attachment:
    url: str
    filename: str


@dataclass
class DeliveryResult:
    ok: bool
    provider_id: str | None = None
    error: str | None = None
    # A permanent failure (bad number, rejected by the provider) is not retried.
    permanent: bool = False


class Channel(ABC):
    name: str

    @abstractmethod
    def configured(self) -> bool: ...

    @abstractmethod
    async def send(
        self,
        recipient: str,
        body: str,
        attachment: Attachment | None = None,
        subject: str | None = None,
    ) -> DeliveryResult: ...


class WhatsAppBotChannel(Channel):
    name = "whatsapp"

    def configured(self) -> bool:
        return bool(settings.whatsapp_bot_url and settings.whatsapp_bot_token)

    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {settings.whatsapp_bot_token}"}

    async def send(
        self,
        recipient: str,
        body: str,
        attachment: Attachment | None = None,
        subject: str | None = None,
    ) -> DeliveryResult:
        payload: dict = {"to": recipient, "text": body}
        if attachment is not None:
            payload["document"] = {"url": attachment.url, "filename": attachment.filename}
        try:
            # Documents take longer: the bot downloads the file before sending it.
            timeout = httpx.Timeout(90.0, connect=5.0) if attachment else TIMEOUT
            async with httpx.AsyncClient(timeout=timeout) as client:
                response = await client.post(
                    f"{settings.whatsapp_bot_url}/send", json=payload, headers=self._headers()
                )
        except httpx.HTTPError as exc:
            return DeliveryResult(ok=False, error=f"bot unreachable: {exc.__class__.__name__}")
        if response.status_code == 200:
            return DeliveryResult(ok=True, provider_id=response.json().get("id"))
        detail = response.text[:300]
        # 404: the number has no WhatsApp; retrying cannot help.
        return DeliveryResult(
            ok=False,
            error=f"bot {response.status_code}: {detail}",
            permanent=response.status_code == 404,
        )

    async def status(self) -> dict:
        if not self.configured():
            return {"configured": False, "state": "disabled"}
        try:
            async with httpx.AsyncClient(timeout=TIMEOUT) as client:
                response = await client.get(
                    f"{settings.whatsapp_bot_url}/status", headers=self._headers()
                )
            response.raise_for_status()
            return {"configured": True, **response.json()}
        except httpx.HTTPError:
            return {"configured": True, "state": "unreachable"}

    async def logout(self) -> dict:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            response = await client.post(
                f"{settings.whatsapp_bot_url}/logout", headers=self._headers()
            )
        response.raise_for_status()
        return response.json()


class TwilioSmsChannel(Channel):
    name = "sms"

    def configured(self) -> bool:
        return (
            settings.sms_provider == "twilio"
            and bool(settings.twilio_account_sid)
            and bool(settings.twilio_auth_token)
            and bool(settings.twilio_from)
        )

    async def send(
        self,
        recipient: str,
        body: str,
        attachment: Attachment | None = None,
        subject: str | None = None,
    ) -> DeliveryResult:
        url = (
            "https://api.twilio.com/2010-04-01/Accounts/"
            f"{settings.twilio_account_sid}/Messages.json"
        )
        try:
            async with httpx.AsyncClient(timeout=TIMEOUT) as client:
                response = await client.post(
                    url,
                    data={"To": f"+{recipient}", "From": settings.twilio_from, "Body": body},
                    auth=(settings.twilio_account_sid, settings.twilio_auth_token),
                )
        except httpx.HTTPError as exc:
            return DeliveryResult(ok=False, error=f"twilio unreachable: {exc.__class__.__name__}")
        if response.status_code in (200, 201):
            return DeliveryResult(ok=True, provider_id=response.json().get("sid"))
        # 4xx from Twilio (invalid number, unverified trial recipient) will not fix itself.
        return DeliveryResult(
            ok=False,
            error=f"twilio {response.status_code}: {response.text[:300]}",
            permanent=400 <= response.status_code < 500 and response.status_code != 429,
        )


_TAGS = re.compile(r"<[^>]+>")


def plain_text(html: str) -> str:
    """The text part of an email, for clients that do not render HTML."""
    text = re.sub(r"(?i)<br\s*/?>|</p>|</h[1-6]>|</tr>|</li>", "\n", html)
    text = re.sub(r"(?is)<(style|head)[^>]*>.*?</\1>", "", text)
    text = _TAGS.sub("", text)
    lines = [" ".join(line.split()) for line in text.splitlines()]
    return "\n".join(line for line in lines if line).replace("&nbsp;", " ").replace("&amp;", "&")


class ResendEmailChannel(Channel):
    name = "email"

    def configured(self) -> bool:
        return bool(settings.resend_api_key and settings.email_from)

    async def send(
        self,
        recipient: str,
        body: str,
        attachment: Attachment | None = None,
        subject: str | None = None,
    ) -> DeliveryResult:
        payload: dict = {
            "from": settings.email_from,
            "to": [recipient],
            "subject": subject or "Élité Intel",
            "html": body,
            "text": plain_text(body),
        }
        if settings.email_reply_to:
            payload["reply_to"] = settings.email_reply_to
        try:
            async with httpx.AsyncClient(timeout=TIMEOUT) as client:
                response = await client.post(
                    "https://api.resend.com/emails",
                    json=payload,
                    headers={"Authorization": f"Bearer {settings.resend_api_key}"},
                )
        except httpx.HTTPError as exc:
            return DeliveryResult(ok=False, error=f"resend unreachable: {exc.__class__.__name__}")
        if response.status_code == 200:
            return DeliveryResult(ok=True, provider_id=response.json().get("id"))
        # 4xx (bad address, unverified domain) will not fix itself; 429 and 5xx are retried.
        return DeliveryResult(
            ok=False,
            error=f"resend {response.status_code}: {response.text[:300]}",
            permanent=400 <= response.status_code < 500 and response.status_code != 429,
        )


whatsapp = WhatsAppBotChannel()
sms = TwilioSmsChannel()
email = ResendEmailChannel()

CHANNELS: dict[str, Channel] = {whatsapp.name: whatsapp, sms.name: sms, email.name: email}
