# Proposal: Stakeholder MVP

## Intent

The first requirements session with the stakeholder ([docs/mds/feats.md](../../../docs/mds/feats.md)) asked for eight changes before the store opens online.
They turn the pilot into a sellable MVP: customers pay recharges from home by bank transfer or cash on delivery, the owner hears and sees every confirmed order, and the site shows what the shop really sells and where it is.

## Scope

### In Scope

| # | Stakeholder request | What ships |
|---|---|---|
| 1a | Drag-and-drop upload and "send by WhatsApp" to 3012667435 | Drop zone with a WhatsApp button under it; the chat opens pre-typed with the print type and a traceable reference (`W…`) that also lands in the console |
| 1b | Choose the print type before sending the file | Laser (receipts, barcodes; B/N or color; bond or opalina), normal, photo; priced per type |
| 2 | Every confirmed order notified in an admin panel with growth indicators, inventory, products and customers; also by a WhatsApp bot | Notification bell, "Crecimiento" (sales, orders, ticket, customers vs. previous period, inventory value), "Clientes", "Inventario"; a WhatsApp linked-device bot on the store number |
| 3 | Admin view of visits to élité.com, time on site and most requested services | "Visitas": anonymous first-party analytics, no cookies |
| 4 | Accounts with good security practices: name, phone, email, consent for offers | Registration and password login, lockout, rate limits, rotating refresh sessions, offer consent with timestamp, CSV export of consenting contacts |
| 5 | "Recarga desde tu casa": cash on delivery, transfer to 3012667435, notify by SMS, WhatsApp and panel, voice announcement, trace by code; Bemóvil prices and catalog; "Conoce todos nuestros servicios Bemóvil" | Transfer and `cod` payment methods, staff confirmation, outbox to WhatsApp and SMS, speaker in the console, search by code, 93 plans at Bemóvil prices, `/servicios` with 13 Bemóvil categories |
| 6 | Home shows only six product groups, with copyright-free imagery | Pens, paper reams, manila envelopes, phone accessories, computer accessories, gifts; original line-art illustrations |
| 7 | Store location at the end of the home, like elite.foundable.app | Hours (Mon-Sat 8:00 a. m. to 6:00 p. m.), address Cra 32 # 10-48, a drawn street card and Google Maps directions |
| 8 | "Conócenos" with a short video of the shop and the photo of the employee | Section on the home, video and photo uploaded from the console |

### Out of Scope

- Automatic bank reconciliation: a person checks the account and confirms each transfer.
- Automatic Bemóvil sales: Bemóvil has no API; the operator completes every sale.
- A QR for payments: the stakeholder will provide it later; the UI says so.
- Real photos of the employee and the shop video: uploaded by the owner from the console.

## Capabilities

### New Capabilities

- `accounts`: customer registration, password login, sessions, consent.
- `notifications`: staff notifications, voice, WhatsApp bot and SMS outbox.
- `visit-analytics`: anonymous visits, time on site, interactions.
- `bemovil-services`: Bemóvil catalog and service orders.
- `site-content`: store info, "Conócenos" media.

### Modified Capabilities

- `payments`: bank transfer confirmed by staff, cash on delivery.
- `print-jobs`: print types and the WhatsApp channel.
- `topups`: Bemóvil prices, more operators, package descriptions.
- `admin-console`: growth, customers, visits, channels, search by code.
- `order-lifecycle`: `bemovil` service completes like a top-up.

## Human in the loop

Nothing new runs without a person.
A transfer is only "paid" when staff press "Confirmar pago recibido" after seeing the money.
The bot only sends messages; it never reads chats or executes anything.
Bemóvil requests reach the counter as a work sheet; the operator sells in Bemóvil and closes the order.

## Rollback

Every change is additive.
Schema upgrades only add columns or widen `plans.data_gb` to a float, so the previous release still runs on the upgraded database.
Rolling back is redeploying the previous commit; the WhatsApp bot container can be stopped on its own and notifications fall back to the console.
