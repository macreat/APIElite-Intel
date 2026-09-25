# Tasks: Elite Commerce MVP

## Review Workload Forecast

| Field | Value |
|-------|-------|
| Estimated changed lines | 6000-8000 (greenfield) |
| 400-line budget risk | High |
| Chained PRs recommended | No: greenfield repository, reviewed per work unit commit |
| Delivery strategy | work-unit commits on `main` |

### Work Units

| Unit | Goal | Owner | Focused test command |
|------|------|-------|----------------------|
| WU-1 | SDD artifacts and repository scaffold | coordinator | n/a |
| WU-2 | commerce-core service | executor (`tasks/wo-commerce-core.md`) | `cd app/microservices/commerce && pytest` |
| WU-3 | Local agent | executor (`tasks/wo-agent.md`) | `cd app/agent && npm test` |
| WU-4 | Storefront, admin console, practice Bimovil | executor (`tasks/wo-frontend.md`) | `cd app/frontend && npm test && npm run build` |
| WU-5 | Immersive demo and PRD | coordinator | open `docs/demo.html`; `pdflatex docs/prdElite.tex` |
| WU-6 | Compose, E2E, verify, archive | coordinator | `docker compose up -d --build` + `tests/e2e` |

## Phase 1: Foundation

- [x] 1.1 Scaffold directories with a README per folder, root README, `.gitignore`, `docker-compose.yml`.
- [x] 1.2 `commerce`: config, async DB, error envelope, event bus, security helpers, health.
- [x] 1.3 `commerce`: seed loader for operators, plans, print rates, categories, 139 products, staff users, bootstrap agent device.

## Phase 2: Order Core

- [x] 2.1 Order model, tracking code generator, idempotency handling.
- [x] 2.2 State machine with service-specific terminals, audit events, reason rule.
- [x] 2.3 Public tracking with masking; expiry sweep.

## Phase 3: Services

- [x] 3.1 Top-ups: operators, plans, phone normalization, create order.
- [x] 3.2 Printing: signed upload, magic-byte check, PDF page count, page ranges, rates, quote, create, pickup code, retention sweep, signed download.
- [x] 3.3 Catalog: listing, accent-insensitive search, detail, checkout with stock checks, decrement on confirm, low-stock alerts.
- [x] 3.4 Payments: provider interface, sandbox checkout, signed webhook, dedupe, store payment.
- [x] 3.5 Notifications: web messages per status change.

## Phase 4: Real Time and Admin

- [x] 4.1 Agent hub: device auth, hello/welcome, dispatch, ack, replay oldest first, resend unacked, heartbeat, result dedupe, operator_confirmed rule.
- [x] 4.2 Admin hub `/admin/ws` with JWT auth and pushes.
- [x] 4.3 Auth: OTP, staff login, JWT + refresh, roles.
- [x] 4.4 Admin CRUD, agent devices, stock alerts, daily report, `/orders/me`.
- [x] 4.5 Elite Intel connector with retry, disabled by default.

## Phase 5: Local Agent

- [x] 5.1 Connection with hello, heartbeat 15 s, backoff with jitter.
- [x] 5.2 Store: processed keys and outbox, atomic writes.
- [x] 5.3 Executors: topup (Playwright pre-fill, never submit, clipboard fallback), print (download, convert, open dialog), dry-run mode.
- [x] 5.4 Operator prompt and result sending with `operator_confirmed`.

## Phase 6: Frontend

- [x] 6.1 Visual system tokens, layout shell, API client with idempotency keys.
- [x] 6.2 Top-up flow in 4 steps.
- [x] 6.3 Print flow: upload, options, live quote, pay.
- [x] 6.4 Catalog, cart, checkout.
- [x] 6.5 Sandbox payment page, tracking page, account with OTP.
- [x] 6.6 Admin: login, live queue, agent status, CRUD pages, report.
- [x] 6.7 Practice Bimovil page.
- [x] 6.8 First-visit discovery tour.

## Phase 7: Proposal Artifacts

- [x] 7.1 `docs/demo.html` immersive journey with unlockable platform map.
- [x] 7.2 `docs/prdElite.tex` compiled to `docs/prdElite.pdf`.
- [x] 7.3 `docs/architecture/architecture.md` and Mermaid diagrams.

## Phase 8: Verification

- [x] 8.1 Unit and integration suites green, lint clean.
- [x] 8.2 Compose stack healthy; E2E journeys pass with screenshots reviewed.
- [x] 8.3 `verify-report.md`, then archive: sync main specs, move change to `archive/`.
