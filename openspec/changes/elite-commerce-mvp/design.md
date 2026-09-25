# Design: Elite Commerce MVP

## Technical Approach

One cloud deployable (`commerce`, FastAPI) holds every SPEC §6.3 service as a module with its own tables, schemas and routers.
Modules talk through an in-process event bus that uses the SPEC event names (`order.created`, `order.status_changed`, `payment.approved`, `stock.low`, ...), so moving to Redis Streams in Phase 1 changes the transport, not the contracts.
nginx serves the React build and proxies `/api`, `/agent/ws` and `/admin/ws` to `commerce`, acting as the edge gateway (TLS, body size, timeouts).
The Node.js agent on the shop PC dials `/agent/ws`, receives orders, prepares them on the desktop and waits for a human.

```
 Customer phone          Cloud (docker compose "elite")                      Shop PC
┌──────────────┐   ┌──────────────────────────────────────────────┐   ┌───────────────────────┐
│ React SPA    │──►│ nginx :3300 ─► commerce :9302 (FastAPI)      │◄──│ elite-agent (Node/TS) │
│ /admin       │   │                 auth orders topups print     │WSS│  outbound only        │
└──────────────┘   │                 catalog payments notify agent│   │  Playwright ► Bimovil │
                   │                 ▼            ▼               │   │  print dialog         │
                   │           PostgreSQL :5732  /data/uploads    │   │  outbox.json          │
                   └──────────────────────────────────────────────┘   └───────────────────────┘
```

## Architecture Decisions

| # | Decision | Options | Choice and rationale | SPEC §15 |
|---|---|---|---|---|
| ADR-1 | Service topology | 7 microservices / modular monolith | Modular monolith with extraction seams: the risks are the agent channel and idempotency, not scale; one deployable fits a single-store budget | 1, 3 |
| ADR-2 | Gateway | Laravel 12 + Reverb / nginx + FastAPI WebSockets | nginx edge now; Laravel + Reverb in Phase 1 when multi-branch auth justifies it. WebSocket protocol is documented so Reverb can take it over | 2 |
| ADR-3 | Messaging | Redis Streams / in-process bus | In-process bus with the same event names; persistent `order_event` table is the source of truth, so no event is lost on restart | - |
| ADR-4 | Persistence | SQLAlchemy sync / async | SQLAlchemy 2.0 async (asyncpg in prod, aiosqlite in tests): WebSocket hubs and HTTP share one event loop without thread hops | - |
| ADR-5 | Object storage | MinIO / local volume + HMAC URLs | Local volume behind HMAC-signed, expiring URLs; the `Storage` interface has a MinIO/S3 implementation slot for Phase 1 | - |
| ADR-6 | Payments | Wompi / Mercado Pago / sandbox | `PaymentProvider` interface, `sandbox` implementation in the MVP, provider chosen by env | 4 |
| ADR-7 | Plans source | scraping / admin-managed | Admin-managed with `reference` flag | 5 |
| ADR-8 | Notifications | WhatsApp / web | Web notifications stored per order and shown in tracking; `NotificationChannel` interface for WhatsApp in Phase 1 | 6 |
| ADR-9 | Elite Intel integration | migrate / connect | Event connector to existing `POST /api/v1/transactions`, disabled by default | 7 |
| ADR-10 | Frontend styling | Tailwind / CSS tokens | Plain CSS custom properties shared with `docs/demo.html`, so the proposal and the product are one visual system; no utility framework needed for this surface | - |
| ADR-11 | Agent confirmation | auto / human | Agent never submits provider forms; `order.result` requires `operator_confirmed: true` | Principle §1 |

## Module Layout (`app/microservices/commerce`)

```
commerce/
├── main.py            # app factory, lifespan (create_all, seed, sweeps), routers, error handlers
├── config.py          # pydantic-settings, all env below
├── db.py              # async engine, session dependency, Base
├── bus.py             # EventBus: subscribe(name, handler), publish(name, payload) after commit
├── security.py        # bcrypt, JWT, HMAC sign/verify, token hashing
├── errors.py          # ApiError(code, status, message, field?) -> {"error": {...}}
└── modules/
    ├── auth/          # users, otp_codes, refresh; /auth/*
    ├── orders/        # orders, order_events, state machine, tracking; /orders/*, /admin/orders*
    ├── topups/        # operators, plans; /topups*
    ├── printing/      # print_uploads, print_files, print_rates, page counting, retention
    ├── catalog/       # categories, products, order_items, stock alerts; /products, /cart/checkout
    ├── payments/      # payments, processed webhook ids, provider interface, sandbox
    ├── notifications/ # notifications per order
    ├── agent/         # agent_devices, AgentHub, dispatcher, /agent/ws, signed file download
    ├── admin/         # AdminHub /admin/ws, CRUD, reports
    └── connector/     # Elite Intel transactions connector
```

## Data Model

| Table | Key columns |
|---|---|
| `users` | id uuid, role (`customer`/`operator`/`admin`), email unique null, phone unique null, password_hash null, name, active |
| `otp_codes` | phone, code_hash, expires_at, attempts |
| `orders` | id (`ord_` + ULID), service (`topup`/`print`/`catalog`), status, amount_cop int, payment_method (`online`/`store`), idempotency_key unique, tracking_code unique, pickup_code null, customer_id null, customer_name, customer_phone, created_at, updated_at, dispatched_at, acked_at |
| `order_events` | id, order_id, from_status, to_status, actor_type, actor_id, source, reason, at (insert-only) |
| `topup_details` | order_id, operator_id, plan_id, phone |
| `operators` / `plans` | operator: id slug, name, color, active; plan: id slug, operator_id, name, kind, amount_cop, validity_days, data_gb, reference, active |
| `print_uploads` | id, filename, content_type, kind, size_bytes, pages null, storage_key, created_at, purged_at |
| `print_files` | order_id, upload_id, copies, page_range, printed_pages, color, size, duplex, subtotal_cop |
| `print_rates` | key (`bw_carta`,`bw_oficio`,`color_carta`,`color_oficio`,`duplex_extra`), price_cop, reference |
| `categories` / `products` | product: id, sku unique, name, name_search (unaccented lower), category_id, price_cop, stock null, low_stock_threshold default 2, description, active |
| `order_items` | order_id, product_id, quantity, unit_price_cop |
| `stock_alerts` | product_id, stock, created_at, resolved_at |
| `payments` | id, order_id, provider, status, checkout_token, created_at |
| `webhook_events` | provider_event_id unique |
| `notifications` | order_id, channel (`web`), message, created_at |
| `agent_devices` | id, name, token_hash, revoked_at, last_seen_at, agent_version |

Seed on empty tables: 4 operators with reference plans, 5 print rates, 6 categories and 139 products from `data/seed_catalog.json`, one admin and one operator from env.

## State Machine

```
CREATED ─► AWAITING_PAYMENT ─┬─► PENDING_OPERATOR ─► IN_PROGRESS ─┬─► COMPLETED            (topup only)
                             └─► CANCELLED (expiry)              ├─► READY_FOR_PICKUP ─► DELIVERED (print, catalog)
                                                                 └─► FAILED ─► REFUNDED
```

`orders.service.transition(order, to, actor, reason=None, source)` is the ONLY writer of `orders.status`.
Inside the same DB transaction it runs synchronous hooks (catalog stock decrement on entering `PENDING_OPERATOR`, pickup-code check on `DELIVERED`), then after commit publishes `order.status_changed`.

After-commit subscribers:

| Event | Subscriber | Effect |
|---|---|---|
| `order.created` | AdminHub | push to consoles |
| `order.status_changed` | AdminHub | push to consoles |
| `order.status_changed` to `PENDING_OPERATOR` | Dispatcher | send `order.dispatch` if an agent is online |
| `order.status_changed` | notifications | store customer message |
| `order.status_changed` to `COMPLETED`/`DELIVERED` | connector | post to Elite Intel if enabled |
| `payment.approved` | orders | transition to `PENDING_OPERATOR` |
| `stock.low` | AdminHub | push alert |

## HTTP API (`/api/v1`)

Errors: `{"error": {"code": "invalid_transition", "message": "...", "field": null}}`.
Money is integer COP. Timestamps are ISO-8601 UTC.

| Method | Path | Role | Notes |
|---|---|---|---|
| GET | `/health` | public | `{status, db, agent_online}` (outside `/api/v1` too) |
| POST | `/auth/otp` | public | `{phone}` -> `{sent: true, dev_code?}` |
| POST | `/auth/verify` | public | `{phone, code}` -> `{access_token, refresh_token, user}` |
| POST | `/auth/login` | public | staff `{email, password}` -> tokens |
| POST | `/auth/refresh` | public | `{refresh_token}` -> tokens |
| GET | `/topups/operators` | public | |
| GET | `/topups/operators/{id}/plans` | public | |
| POST | `/topups` | public/customer | `Idempotency-Key`; `{operator, phone, plan_id, payment_method, customer_name?}` -> `{order_id, status, amount, currency, tracking_code, checkout_url?}` |
| POST | `/print-jobs/uploads` | public | `{filename, content_type, size_bytes}` -> `{upload_id, upload_url, expires_at}` |
| PUT | `/print-jobs/uploads/{id}?exp&sig` | public (signed) | raw body -> `{upload_id, kind, pages}` |
| POST | `/print-jobs/quote` | public | files options -> `{files:[{upload_id, printed_pages, subtotal}], total, estimated}` |
| POST | `/print-jobs` | public/customer | `Idempotency-Key`; `{files:[{upload_id, copies, page_range, color, size, duplex}], payment_method, customer_name, customer_phone}` -> order + `pickup_code` |
| GET | `/print-rates` | public | |
| GET | `/categories` | public | with counts |
| GET | `/products` | public | `q, category, in_stock, page, page_size` |
| GET | `/products/{id}` | public | |
| POST | `/cart/checkout` | public/customer | `Idempotency-Key`; `{items:[{product_id, quantity}], payment_method, customer_name, customer_phone}` |
| GET | `/orders/track/{tracking_code}` | public | masked, with timeline and notifications |
| GET | `/orders/me` | customer | |
| GET | `/orders/{id}` | customer owner / staff | |
| GET | `/payments/sandbox/{token}` | public | payment summary for the sandbox page |
| POST | `/payments/sandbox/{token}` | public | `{decision: "approve"|"decline"}`; server builds and self-verifies a signed webhook |
| POST | `/payments/webhook` | provider | `X-Signature: sha256=<hex>` over raw body; `{event_id, type, payment_id}` |
| GET | `/admin/orders` | operator | `service, status, page` |
| PATCH | `/admin/orders/{id}` | operator | `{status, reason?, pickup_code?}` |
| GET | `/admin/agent` | operator | `{online, last_seen_at, device}` |
| POST/GET/DELETE | `/admin/agent-devices` | admin | issue returns the plain token ONCE |
| CRUD | `/admin/products`, `/admin/plans`, `/admin/print-rates`, `/admin/categories` | admin | deactivate = `active:false` |
| GET | `/admin/alerts/stock` | operator | |
| GET | `/admin/reports/daily?date=` | admin | |

## WebSocket Protocols

Agent (`/agent/ws`), JSON text frames:

```
agent  -> {"type":"hello","token":"...","agent_version":"0.1.0"}
server -> {"type":"welcome","device_id":"...","heartbeat_interval_s":15}
server -> {"type":"order.dispatch","order_id":"ord_...","service":"topup","payload":{...},"idempotency_key":"...","issued_at":"..."}
agent  -> {"type":"order.ack","order_id":"ord_...","idempotency_key":"..."}
agent  -> {"type":"heartbeat","at":"..."}
agent  -> {"type":"order.result","result_id":"uuid","order_id":"ord_...","status":"COMPLETED","reason":null,"operator_confirmed":true}
server -> {"type":"order.result.accepted","result_id":"uuid","order_id":"ord_..."}
server -> {"type":"error","code":"...","message":"..."}
```

Dispatch payloads: topup `{operator, operator_name, phone, plan_id, plan_name, amount_cop}`; print `{pickup_code, files:[{file_id, filename, download_url, copies, page_range, color, size, duplex}]}`; catalog `{pickup_code, items:[{sku, name, quantity}]}`.
Only one active agent connection per device; a new `hello` replaces the old socket.
Results are deduplicated by `result_id`.

Admin (`/admin/ws`): first frame `{"type":"auth","token":"<jwt>"}`, then server pushes `order.created`, `order.status_changed` (full order summary), `agent.status` and `stock.low`.

## Agent (`app/agent`)

```
src/
├── index.ts          # load config, start connection, wire executors, optional TTY operator prompt
├── config.ts         # ELITE_SERVER_URL, ELITE_DEVICE_TOKEN, AGENT_MODE (dry-run|desktop), BIMOVIL_URL, BIMOVIL_SELECTORS, DATA_DIR
├── connection.ts     # WebSocket client, hello, heartbeat 15 s, exponential backoff 1 s..30 s with jitter
├── protocol.ts       # message types and guards
├── store.ts          # processed keys + outbox persisted as JSON in DATA_DIR (atomic write via rename)
├── executors/topup.ts # desktop: Playwright persistent context, fill selectors, never submit; fallback clipboard
├── executors/print.ts # download signed URLs, DOCX via soffice when present, open print dialog (Windows: SumatraPDF -print-dialog)
└── operator.ts       # readline prompt "c = completar, f = fallida" when stdin is a TTY
```

In `dry-run` mode (Docker default) executors log what they would do and write the prepared files to `DATA_DIR/prepared/`; the operator closes orders from the admin console.
The frontend ships `/sandbox/bimovil`, a clearly labelled practice page whose form fields match the default selector map, so the desktop executor can be demonstrated without touching the real provider.

## Frontend (`app/frontend`)

React 19, TypeScript, Vite, React Router, no UI kit.
Customer routes: `/`, `/recargas`, `/impresiones`, `/tienda`, `/tienda/:id`, `/carrito`, `/pago/:token`, `/pedido/:tracking`, `/cuenta`.
Staff routes: `/admin/login`, `/admin` (live queue), `/admin/catalogo`, `/admin/planes`, `/admin/tarifas`, `/admin/agente`, `/admin/reportes`.
Practice route: `/sandbox/bimovil`.
Tracking polls every 3 s; the admin queue uses `/admin/ws` and reconnects with backoff.
Guided tour: a first-visit overlay that walks the three services in place, persisted in `localStorage` with try/catch.

### Visual system (shared with `docs/demo.html`)

The subject is a print-and-top-up counter, so the identity comes from process printing: paper, the four process inks and registration marks.

| Token | Value | Use |
|---|---|---|
| `--paper` | `#F3F5F7` | page ground |
| `--sheet` | `#FFFFFF` | raised surfaces |
| `--key` | `#23264A` | text, key plate |
| `--cyan` | `#0093D0` | top-ups, primary actions, success |
| `--magenta` | `#CF0A6E` | failure, destructive, alerts |
| `--yellow` | `#FFC400` | pending, attention (never text on paper) |
| `--rule` | `#CBD2DA` | lines |
| `--muted` | `#5A6079` | secondary text |

Type: Archivo (variable width axis) for everything; display at width 125 and weight 800, body at width 100.
Signature: headlines printed "out of register" (cyan, magenta and yellow offsets) that slide into register when an order is confirmed.
Registration marks and crop marks are structure, used only to frame the active scene or ticket.

## Configuration

| Var | Default | Used by |
|---|---|---|
| `DATABASE_URL` | `postgresql+asyncpg://elite:elite@postgres:5432/elite` | commerce |
| `JWT_SECRET`, `SIGNING_SECRET`, `WEBHOOK_SECRET` | required | commerce |
| `ADMIN_EMAIL`/`ADMIN_PASSWORD`, `OPERATOR_EMAIL`/`OPERATOR_PASSWORD` | dev values in `env.example` | seed |
| `AGENT_BOOTSTRAP_TOKEN` | empty | seed registers a device with this token (dev only) |
| `PUBLIC_BASE_URL` | `http://localhost:3300` | signed URLs, checkout |
| `UPLOAD_DIR`, `RETENTION_DAYS` | `/data/uploads`, `7` | printing |
| `PAYMENT_EXPIRY_MINUTES` | `30` | orders |
| `OTP_DEV_ECHO` | `true` in dev | auth |
| `ELITE_CONNECTOR_URL`, `ELITE_CONNECTOR_TOKEN` | empty | connector |

## Sequence: top-up paid in store

```mermaid
sequenceDiagram
  actor C as Cliente
  participant W as SPA
  participant API as commerce
  participant A as Agente
  actor Op as Operador
  C->>W: operador, número, plan, pagar en tienda
  W->>API: POST /topups (Idempotency-Key)
  API->>API: CREATED -> AWAITING_PAYMENT -> PENDING_OPERATOR
  API-->>W: tracking_code
  API->>A: order.dispatch
  A->>API: order.ack (IN_PROGRESS)
  A->>A: abre Bimóvil y precarga, sin confirmar
  Op->>A: verifica y ejecuta en Bimóvil
  Op->>API: PATCH COMPLETED (panel) o order.result (agente)
  API-->>W: tracking muestra "Recarga exitosa"
```

## Testing Strategy

| Layer | Tool | Covers |
|---|---|---|
| Unit | Pytest | state machine table, phone normalization, page range parsing, pricing, HMAC, tracking code alphabet |
| Integration | Pytest + httpx + aiosqlite + Starlette WebSocket test client | every scenario in the delta specs, including agent replay and dedupe |
| Agent | Vitest | backoff, outbox persistence, duplicate key ignore, result requires operator |
| Frontend | Vitest | money formatting, phone validation, quote math |
| E2E | Playwright (Python) against `docker compose` | top-up in store reaches agent and is completed from admin; print upload priced; catalog checkout decrements stock |

## Open Questions

- Real plan list and print rates from the owner (seeded as reference values).
- Bimovil form selectors on the owner's account (configurable map).
- Payment gateway contract (Wompi or Mercado Pago).
