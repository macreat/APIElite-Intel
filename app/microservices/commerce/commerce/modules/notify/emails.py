# ruff: noqa: E501 - email HTML keeps each element on one line so it reads like the email.
"""Customer emails. Table layout and inline styles, because email clients ignore most CSS."""

from datetime import datetime
from html import escape
from zoneinfo import ZoneInfo

from ...config import settings

_MONTHS = (
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
)

NAVY = "#0b1222"
MINT = "#00c9a2"
INK = "#0f1a33"
MUTED = "#5b6b86"


def spanish_date(moment: datetime) -> str:
    local = moment.astimezone(ZoneInfo(settings.store_timezone))
    return f"{local.day} de {_MONTHS[local.month - 1]} de {local.year}"


def welcome_email(
    *, name: str, code: str, percent: int, expires_at: datetime, accepts_offers: bool
) -> tuple[str, str]:
    """Subject and HTML for a new customer: they are a client now, and here is their bonus."""
    first = escape(name.split()[0]) if name.strip() else ""
    greeting = f"¡Hola, {first}!" if first else "¡Hola!"
    site = settings.public_base_url.rstrip("/")
    order_url = f"{site}/impresiones?src=correo-bienvenida"
    account_url = f"{site}/cuenta?src=correo-bienvenida"
    offers = (
        "Como aceptaste recibir ofertas, serás de los primeros en enterarte de nuestros "
        "descuentos y novedades."
        if accepts_offers
        else "¿Quieres enterarte primero de ofertas y buenos descuentos? Actívalo en "
        f'<a href="{account_url}" style="color:{MINT};">Mi cuenta</a>.'
    )
    subject = f"¡Ya eres cliente de Élité Intel! Tu {percent} % de bienvenida"
    html = f"""<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(subject)}</title></head>
<body style="margin:0;padding:0;background:#eef2f7;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f7;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;font-family:Inter,Segoe UI,Arial,sans-serif;color:{INK};">
<tr><td style="background:{NAVY};padding:22px 28px;">
<span style="font-size:18px;font-weight:800;letter-spacing:3px;color:#ffffff;">ÉLITÉ <span style="color:{MINT};">INTEL</span></span>
<div style="font-size:12px;letter-spacing:2px;color:#7eead4;margin-top:4px;">PAPELERÍA · RECARGAS · IMPRESIONES</div>
</td></tr>
<tr><td style="padding:28px 28px 8px 28px;">
<h1 style="margin:0 0 12px 0;font-size:24px;line-height:1.25;">{greeting} Ya eres cliente de Élité Intel.</h1>
<p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">Gracias por crear tu cuenta. Desde hoy puedes pedir tus impresiones, recargas y papelería desde el celular y recogerlas listas, sin filas.</p>
<p style="margin:0 0 8px 0;font-size:15px;line-height:1.6;">Para empezar, te damos un <strong>{percent} % de descuento</strong> en tu próxima impresión o compra de papelería:</p>
</td></tr>
<tr><td style="padding:8px 28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:2px dashed {MINT};border-radius:12px;">
<tr><td align="center" style="padding:18px;">
<div style="font-size:12px;letter-spacing:2px;color:{MUTED};">TU CÓDIGO</div>
<div style="font-size:28px;font-weight:800;letter-spacing:3px;color:{NAVY};margin-top:4px;">{escape(code)}</div>
<div style="font-size:13px;color:{MUTED};margin-top:6px;">Un solo uso · válido hasta el {spanish_date(expires_at)}</div>
</td></tr></table>
</td></tr>
<tr><td style="padding:16px 28px 0 28px;font-size:14px;line-height:1.6;color:{INK};">
Si pides con tu cuenta abierta, el descuento se aplica solo. Si no, escribe el código al hacer el pedido.
</td></tr>
<tr><td align="center" style="padding:22px 28px;">
<a href="{order_url}" style="display:inline-block;background:{MINT};color:#04231c;text-decoration:none;font-weight:700;font-size:15px;padding:13px 26px;border-radius:10px;">Hacer un pedido</a>
</td></tr>
<tr><td style="padding:0 28px 24px 28px;font-size:14px;line-height:1.6;color:{INK};">{offers}</td></tr>
<tr><td style="background:#f5f7fb;padding:18px 28px;font-size:12px;line-height:1.6;color:{MUTED};">
Élité Intel · {escape(settings.store_address)}<br>
{escape(settings.store_hours)}<br>
Recibes este correo porque creaste una cuenta en élité.com.
</td></tr>
</table>
</td></tr></table>
</body></html>"""
    return subject, html
