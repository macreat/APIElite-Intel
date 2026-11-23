# whatsapp-bot

A WhatsApp linked device (like WhatsApp Web) for the store's number, built on Baileys.
The commerce service sends every staff alert and customer notification through it, via its outbox.

## API (compose network only, never published)

| Method | Path | Body | Answer |
|---|---|---|---|
| GET | `/health` | | `{ok: true}`, no auth |
| GET | `/status` | | `{state, qr, me, since}`; `qr` is a PNG data URL while `state` is `qr` |
| POST | `/send` | `{to: "573001208303", text}` | `{id}`; 404 when the number has no WhatsApp, 503 while not linked |
| POST | `/pair` | `{phone}` | `{code}`: 8-character pairing code, an alternative to the QR |
| POST | `/logout` | | Unlinks and offers a new QR |

Every endpoint except `/health` needs `Authorization: Bearer $BOT_TOKEN` (16 characters or more).

## Environment

| Variable | Default | Meaning |
|---|---|---|
| `BOT_TOKEN` | required | Shared secret with the commerce service (`WHATSAPP_BOT_TOKEN`) |
| `AUTH_DIR` | `/data/auth` | Link credentials; keep it on a volume so the link survives restarts |
| `PORT` | `9310` | HTTP port |

## Linking

Open the console, **Ajustes > WhatsApp y SMS**, and scan the QR from WhatsApp > Dispositivos vinculados on the store's phone.

## Development

```bash
npm ci && npm run typecheck && npm test
```
