# Design: Stakeholder MVP

## Overview

```
 Customer phone        commerce (FastAPI)                                   whatsapp-bot (Node)
┌──────────────┐  ┌───────────────────────────────────────────────┐   ┌─────────────────────┐
│ /recargas    │─►│ orders ─► payments.start_payment              │   │ Baileys linked      │
│ /impresiones │  │   transfer: AWAITING_PAYMENT                  │   │ device of the store │
│ /servicios   │  │   store/cod: PENDING_OPERATOR                 │   │ number              │
│ /cuenta      │  │ bus: order.status_changed, payment.*          │   │                     │
│ analytics    │─►│   └─► notify: staff_notifications (bell, voice)│   │ POST /send          │
└──────────────┘  │       └─► outbound_messages (outbox) ─────────┼──►│ GET  /status (QR)   │
                  │                └─► Twilio SMS                 │   └─────────────────────┘
 Console          │ admin: metrics, customers, analytics,         │
 /admin/*  ◄──WS──│        channels, site content                 │
                  └───────────────────────────────────────────────┘
```

The modular monolith keeps its shape: four new modules (`notify`, `analytics`, `bemovil`, `site`) talk to the rest only through the event bus and the agent payload registry.

## Decisions

### Payments: transfer confirmed by staff, not a gateway

`payments.start_payment()` is now the single place that decides what follows order creation, for every service.
`transfer` keeps the order in `AWAITING_PAYMENT` until `POST /admin/orders/{id}/confirm-payment`, which records a `Payment(provider="transfer")` and moves the order on as the staff member.
`cod` behaves like `store`: the order goes straight to the counter.
The customer can press "Ya hice la transferencia" (`POST /orders/track/{code}/transfer-reported`), throttled to once every 10 minutes, which raises a spoken staff notification.
Unconfirmed transfers are cancelled after `TRANSFER_EXPIRY_HOURS` (24) by the existing payment sweep.
Prepaid methods are refused for orders whose price is still to be quoted (`amount_cop == 0`).

Rejected: a payment gateway now.
The stakeholder asked for a transfer to a known account, and a real gateway needs merchant onboarding; `online` stays behind `ONLINE_PAYMENTS_ENABLED`.

### Notifications: outbox plus a linked-device bot

Every WhatsApp or SMS is a row in `outbound_messages`, written in the request that causes it and delivered by `outbox_loop` with exponential backoff (30 s doubling, 6 attempts) and permanent-failure detection (404 from the bot, 4xx from Twilio).
A provider being down never blocks an order or loses a message, and the console lists the outbox.
Unconfigured channels mark rows `skipped`, so the history stays honest.

The bot (`app/whatsapp-bot`) is a Baileys linked device of the store number, linked once by scanning a QR shown in the console.
It exposes four token-protected endpoints on the compose network only, paces sends 1.2 s apart, and resolves numbers with `onWhatsApp` before sending.
Staff alerts go to `STORE_NOTIFY_WHATSAPP` (the store's own number lands in "message yourself").

Rejected: WhatsApp Cloud API.
It needs a Meta business verification and template approval per message type, which the store does not have yet; the outbox interface makes switching a new `Channel`.
Rejected: whatsapp-web.js.
It runs a headless Chromium, too heavy for the 2.9 GB server.

### Voice

The console reads `StaffNotification.speak` with the browser's speech synthesis (Spanish voice, short chime first).
Browsers block audio until a gesture, so the speaker toggle unlocks it and remembers the choice per device.

### Accounts

- Passwords: bcrypt, 10 to 72 bytes, a deny list of common passwords, nothing that contains the name, email or phone.
- Login by email or phone with one generic error and a constant-time path for unknown accounts.
- Lockout after 5 failures for 15 minutes; per-IP sliding-window rate limits on every auth endpoint.
- Access JWT for 15 minutes; refresh tokens are opaque, stored hashed in `auth_sessions`, rotated on every use; reusing a rotated token revokes the whole family.
- Changing the password revokes every other session; logout revokes the device's family.
- Consent: `accepts_offers` with `offers_consent_at`; only consenting customers are exported.
- The frontend refreshes once, single-flight, on a 401, because parallel refreshes would trip the reuse detection.

### Analytics without cookies

The visit id is random and lives only in page memory; nothing is stored on the device and the server keeps no IP.
That keeps the cookie banner truthful and avoids personal data, at the cost of counting a reload as a new visit.
Pings every 15 s while the page is visible measure time on site; `sendBeacon` flushes on hide.
Tracking codes and ids are collapsed (`/pedido/:codigo`) so pages aggregate.

### Bemóvil catalog as data

Bemóvil has no public API, so `data/seed_bemovil.json` describes each category with a mode: `link` (recargas), `fixed` (official fees), `customer` (the customer types the amount), `quote` (store prices it), `in_store` (cash services).
Plans were read from the Bemóvil backoffice on 2026-11-22 and generated into `data/seed_topups.json`.
Seeding now syncs: missing rows are inserted, rows still marked as reference values are refreshed, and reference rows the seed dropped are deactivated; anything the owner edited is untouched.

### Schema upgrades

`create_all` never alters tables, so `commerce/migrations.py` runs idempotent PostgreSQL statements (`ADD COLUMN IF NOT EXISTS`, a float widening) after it at every start.

### Home

The product fan is replaced by six category tiles with original SVG line art, so no third-party images or trademarks appear.
The location card is drawn in SVG in the city's grid orientation; the Google Maps link opens directions without embedding a third-party map.

## Risks

| Risk | Mitigation |
|---|---|
| WhatsApp may restrict a number that sends automated messages | Low volume, pacing, only transactional messages, outbox retries; the console keeps working without the bot |
| A customer claims a transfer that never arrived | Staff confirm only after seeing the money with the code in the description |
| Baileys protocol changes | Pinned version, isolated container, `/status` visible in the console |
| SMS needs a paid provider | `SMS_PROVIDER=twilio` behind config; WhatsApp covers customers meanwhile |
