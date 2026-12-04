# Elite Intel - Plataforma de comercio

Online ordering for **Elite Intel**, a Colombian stationery, printing and mobile top-up store that already runs the Elite Intel desktop BI app.
Customers order top-ups, print jobs and stationery from their phone, and each order reaches the shop PC **already prepared**: Bemovil open with the data pre-filled, or the file open in the print dialog.
An operator validates and confirms every order.
Nothing is executed without a human, by design.

---

## Architecture

```
 Customer phone          Cloud (docker compose "elite")                      Shop PC
┌──────────────┐   ┌──────────────────────────────────────────────┐   ┌───────────────────────┐
│ React SPA    │──►│ nginx :3300 ─► commerce :9302 (FastAPI)      │◄──│ elite-agent (Node/TS) │
│ /admin       │   │                 auth orders topups print     │WSS│  outbound only        │
└──────────────┘   │                 catalog payments notify agent│   │  Playwright ► Bemovil │
                   │                 ▼            ▼               │   │  print dialog         │
                   │           PostgreSQL :5732  /data/uploads    │   │  outbox on disk       │
                   └──────────────────────────────────────────────┘   └───────────────────────┘
```

One deployable service holds every SPEC service as its own module, with its own tables and the SPEC event names, so splitting into microservices later changes the transport, not the contracts.
The shop PC exposes no ports: the agent dials out, and the cloud queues orders while it is offline.

Full detail in [docs/architecture/architecture.md](docs/architecture/architecture.md).

---

## Services

| Service | Tech | Port | Description |
|---|---|---|---|
| `frontend` | React 19 + Vite, served by nginx | `3300` | Storefront, live admin console, practice Bemovil page; edge proxy for `/api` and WebSockets |
| `commerce` | FastAPI, SQLAlchemy async | `9302` | Orders, top-ups, printing, catalog, payments, notifications, agent channel, admin |
| `postgres` | PostgreSQL 16 | `5732` | Orders, audit trail, catalog |
| `agent` | Node.js 20 + TypeScript | none | Runs on the shop PC; a dry-run copy runs in compose with `--profile agent` |
| `whatsapp-bot` | Node.js 20 + Baileys | `9310` (internal) | WhatsApp linked device of the store (3001208303): staff alerts and customer notifications |

Ports sit in their own range so this stack runs next to other local projects.

---

## Quick start

```bash
docker compose --profile agent up -d --build
```

| What | Where |
|---|---|
| Storefront | http://localhost:3300 |
| Admin console | http://localhost:3300/admin (`admin@elite.local` / `admin1234`) |
| Operator account | `operador@elite.local` / `operador1234` |
| Interactive API docs | http://localhost:9302/docs |
| Health | http://localhost:3300/health |
| Practice Bemovil page | http://localhost:3300/sandbox/bimovil |

Place a top-up at `/recargas` and watch it arrive in the admin console: the dry-run agent acknowledges it within a second, and you close it from the console.
Stop the agent (`docker stop elite_agent`), place two orders, start it again, and both arrive in order, exactly once.

Development credentials and secrets are compose defaults, suitable only for a local machine.
For production use `docker-compose.prod.yml`, which requires every secret, turns off the OTP echo and the sandbox payment, and publishes the site through Cloudflare Tunnel: follow [docs/DEPLOY.md](docs/DEPLOY.md).

---

## What the MVP does

| Capability | Behaviour |
|---|---|
| Top-ups | "Recarga desde tu casa": 7 operators, 93 plans at Bemóvil prices, pay by Nequi transfer or QR (3012667435), cash on delivery or in store, dispatched to the agent |
| Prepayment | From $10.000 an order is paid by transfer or QR first, in full or with a 50 % deposit; staff confirm the money before it is prepared |
| Bemóvil services | `/servicios`: SOAT, bills, Registraduría, pins, TV, credits and more, with the steps for each; operator completes them in Bemóvil |
| Printing | Type first (laser on bond or opalina, normal, photo); drag and drop or a traced "Enviar por WhatsApp"; PDF, Word, JPG, PNG up to 25 MB; page counting; live quote; pickup code; files deleted after 7 days |
| Catalog | 159 products (Elite Intel price list plus phone and computer accessories and gifts), accent-insensitive search, cart, stock decrement, low-stock alerts |
| Accounts | Sign-up with name, phone, email and offer consent; login by email or phone; lockout, rate limits, rotating refresh sessions; code by WhatsApp |
| Notifications | Outbox with retries to the WhatsApp bot and Twilio SMS; console bell and voice speaker for paid and confirmed orders |
| Visits | Anonymous first-party analytics without cookies: visits, time on site, pages, most requested services |
| Orders | One state machine for every service, idempotent creation, immutable audit trail, public tracking with masked phone |
| Payments | Replaceable provider interface; signed sandbox checkout in the MVP; HMAC-verified, deduplicated webhooks |
| Agent channel | Device tokens (hashed, revocable), heartbeat every 15 s, replay on reconnect, results require operator confirmation |
| Admin | Five sections: Pedidos (live queue, search by code, transfer confirmation), Crecimiento (sales, customers and inventory vs. the previous period, visits, daily report), Clientes (offers CSV), Inventario, Ajustes (prices, WhatsApp, payment QR, Conócenos, shop PC) |
| Home | Recarga desde tu casa, six product groups, Conócenos (video and photo), location with a drawn map and landmarks, SEO and local-business data |
| Elite Intel sync | Completed sales posted to the existing `POST /api/v1/transactions`, disabled until configured |

Plans and print rates are **reference values** and every screen says so; the owner replaces them from the admin console, and edited values stop showing the reference mark.

---

## Repository layout

```
APIElite-Intel/
├── app/
│   ├── agent/                # Local agent for the shop PC (Node.js + TypeScript)
│   ├── frontend/             # Storefront + admin console (React) and the nginx edge
│   └── microservices/
│       └── commerce/         # FastAPI service, one module per SPEC service
├── data/                     # Seeds: real catalog, reference plans and print rates
├── docs/
│   ├── demo.html             # Immersive client proposal (open in a browser)
│   ├── prdElite.pdf          # Product Requirements Document (from prdElite.tex)
│   ├── architecture/
│   ├── diagrams/
│   └── mds/spec.md           # Original SPEC v0.1
├── openspec/                 # Spec-driven development: specs and the archived change
├── tasks/                    # Frozen work orders used during implementation
├── tests/e2e/                # Playwright journeys against the running stack
└── docker-compose.yml
```

---

## Testing

```bash
# Service: 68 tests, one per spec scenario plus units
cd app/microservices/commerce && python -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python -m pytest -q && .venv/bin/ruff check . && .venv/bin/ruff format --check .

# Frontend: lint, types, unit tests, production build
cd app/frontend && npm ci && npm run lint && npm run typecheck && npm test && npm run build

# Agent
cd app/agent && npm ci && npm run typecheck && npm test

# End to end: the three customer journeys on phone and desktop, closed from the console
docker compose --profile agent up -d --build
python -m venv tests/e2e/.venv && tests/e2e/.venv/bin/pip install -r tests/e2e/requirements.txt
tests/e2e/.venv/bin/python -m pytest -q tests/e2e
```

---

## Roadmap

| Phase | Deliverable | Status |
|---|---|---|
| 0 | This MVP installed in the store: pilot with real customers | Built, ready for pilot |
| 1 | Real payment gateway, WhatsApp notices, agent as a Windows service, Laravel gateway, monitoring | Next |
| 2 | Automatic plans through a distributor API, delivery, separate microservices | After measuring Phase 1 |

---

## Documents

- **[Despliegue en el servidor del local](docs/DEPLOY.md)** - servidor, dominio, HTTPS con Cloudflare Tunnel, agente en el mostrador, respaldos (paso a paso, en español)
- [Interactive proposal](docs/demo.html) - a guided journey: you place a top-up, follow it to the shop PC and confirm it as the operator
- [Product Requirements Document](docs/prdElite.pdf) - scope, requirements, architecture, API, timeline, pricing
- [Architecture](docs/architecture/architecture.md) - how it is built and how it evolves
- [SDD change record](openspec/changes/archive/) - exploration, proposal, specs, design, tasks, verification

## License

MIT, see [LICENSE](LICENSE).
