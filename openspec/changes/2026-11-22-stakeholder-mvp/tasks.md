# Tasks: Stakeholder MVP

All tasks are done; each one is covered by the tests named next to it.

## Backend (app/microservices/commerce)

- [x] Idempotent schema upgrades for existing databases (`commerce/migrations.py`).
- [x] Payment methods `transfer` and `cod`; `payments.start_payment()` for every service (`test_transfers_and_notify.py`).
- [x] Staff transfer confirmation, customer "Ya transferí", 24 h expiry of unconfirmed transfers.
- [x] Prepayment threshold ($10.000) with full payment or a 50 % deposit (`test_prepayment.py`).
- [x] Notification outbox, WhatsApp bot channel, Twilio SMS channel, staff notifications with voice text.
- [x] Customer accounts: registration, login by email or phone, lockout, rate limits, rotating refresh sessions, offer consent (`test_accounts.py`).
- [x] Anonymous visit analytics and the growth metrics, customers and offers CSV (`test_bemovil_print_site.py`).
- [x] Print types (laser bond or opalina, normal, photo) and the traced WhatsApp send.
- [x] Bemóvil catalog and requests; Bemóvil prices for 93 plans; seeds that never overwrite owner edits.
- [x] Store info, "Conócenos" media and the payment QR.
- [x] SQLite tests enforce foreign keys, like PostgreSQL.

## WhatsApp bot (app/whatsapp-bot)

- [x] Baileys linked device, QR or pairing code, token-protected internal API (`test/server.test.ts`).

## Agent (app/agent)

- [x] `bemovil` service with a work sheet for the operator (`test/bemovil.test.ts`).

## Frontend (app/frontend)

- [x] Payment picker with transfer, QR, cash on delivery and the deposit choice (`payments.test.tsx`).
- [x] Impresiones: print type first, drag and drop, WhatsApp button.
- [x] Recargas desde tu casa, `/servicios`, Mi cuenta, Tratamiento de datos.
- [x] Home: six product groups, Conócenos, location with the drawn map and landmarks.
- [x] Console: five sections, bell and speaker, search by code, transfer confirmation.
- [x] Anonymous analytics without storage (`analytics.test.ts`).
- [x] SEO: meta tags, Open Graph, schema.org `Store`, `robots.txt`, `sitemap.xml`.

## End to end (tests/e2e)

- [x] Journeys updated for print types and payment methods; new home tests; 64 passing.
- [x] Production test with the stakeholder's phone: transfer order, report, confirmation and completion; WhatsApp messages received; SMS sent through Twilio.

## Conócenos with the real shop (2026-11-23)

- [x] Home "Conócenos" uses the real shop photo with labeled spots (entrada, vitrina, puesto de trabajo, impresora, quien te atiende, accesorios, plastificado, papelería) and the staff portrait.
- [x] The photo and the staff card open the new `/conocenos` route.
- [x] `/conocenos`: silent, stabilized walk from the street to the counter driven by the scroll, without the arm opening the door; the last frame leads into the staff profile.
- [x] Reduced motion gets a plain muted video with controls.
- [x] `virtual_tour` analytics event (start and end of the walk) in the console's Visitas.
- [x] E2E: home photo to tour, scroll to the last frame, profile; reduced-motion fallback.
