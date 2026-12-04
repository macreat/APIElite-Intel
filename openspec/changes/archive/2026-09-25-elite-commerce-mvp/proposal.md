# Proposal: Elite Commerce MVP

## Intent

Customers of Elite Intel today send print files over WhatsApp and dictate phone numbers at the counter, and the operator retypes everything into Bemovil or a print dialog.
This change delivers the Phase 1 scope of SPEC v0.1 as a runnable MVP: the customer orders on the web, and the order reaches the shop PC already prepared, so the operator only validates and confirms.
It also delivers the two client-facing artifacts of the process: an immersive guided demo (`docs/demo.html`) and the PRD (`docs/prdElite.pdf`).

## Scope

### In Scope
- Top-ups: operator, number validation, plan catalog, pay online (sandbox) or pay in store, dispatch to the agent, operator completes or fails with reason (RF-REC-01..08).
- Printing: multi-file upload, per-file options, PDF page counting, price estimate, pickup code, signed download, automatic retention purge (RF-IMP-01..07).
- Catalog: 139 real products, categories, search, cart, pickup order, stock decrement, low-stock alert (RF-CAT-01..05).
- Admin: real-time order queue, agent online status and last heartbeat, CRUD for products, plans and print rates, daily report, roles (RF-ADM-01..07).
- Local agent: outbound WebSocket, heartbeat every 15 s, reconnect with backoff, ack and result messages, local outbox, top-up pre-fill and print preparation executors (SPEC §10).
- Connector: completed orders translated to the Elite Intel `POST /api/v1/transactions` contract (SPEC §11), disabled by default.
- Guided discovery: first-visit interactive tour in the storefront and the immersive `docs/demo.html`.
- PRD in LaTeX compiled to `docs/prdElite.pdf`.

### Out of Scope
- Fully automatic top-ups without operator confirmation.
- Home delivery.
- Real payment gateway credentials (sandbox checkout only; Wompi or Mercado Pago in Phase 1).
- WhatsApp and SMS delivery (web notifications only in the MVP).
- Laravel gateway, Reverb and Redis Streams (deferred to Phase 1, see design).

## Capabilities

### New Capabilities
- `order-lifecycle`: shared order entity, state machine, idempotency, immutable audit log.
- `topups`: operators, plans, number validation, top-up orders.
- `print-jobs`: uploads, page counting, pricing, pickup codes, retention.
- `catalog`: products, categories, cart checkout, stock.
- `payments`: sandbox checkout, signed webhook, pay in store.
- `agent-channel`: device-authenticated outbound WebSocket, dispatch, ack, result, heartbeat, replay.
- `admin-console`: auth, roles, real-time queue, CRUD, reports.
- `guided-discovery`: immersive first-visit tour and proposal demo.

### Modified Capabilities
- None (greenfield).

## Approach

Modular monolith `commerce-core` (FastAPI) where each SPEC §6.3 service is a module with its own tables and emits the same event names.
React storefront and admin behind nginx, which also proxies `/api` and the agent WebSocket.
Node.js agent that dials out, never listens, and hands every order to a human.

## Affected Areas

| Area | Impact | Description |
|---|---|---|
| `app/microservices/commerce/` | New | FastAPI commerce-core service and tests |
| `app/frontend/` | New | React storefront, admin console, guided tour, Bemovil sandbox |
| `app/agent/` | New | Node.js local agent |
| `docker-compose.yml` | New | postgres, commerce, frontend, agent (profile) |
| `docs/` | New | demo.html, PRD source and PDF, architecture, diagrams |
| `data/seed_catalog.json` | New | Real catalog seed |

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Bemovil HTML changes break pre-fill | High | Selector map in config, clipboard fallback, never clicks confirm |
| Agent offline during peak hours | Medium | Cloud queue plus replay in creation order on reconnect, admin alert |
| Reference prices shown as real | Medium | `reference` flag rendered as "valor de referencia" everywhere |

## Rollback Plan

The MVP is greenfield and isolated in its own compose project (`elite`) and port range (3300, 9302, 5732).
Rolling back means `docker compose down`; no existing Elite Intel data is touched because the connector is disabled by default and only ever calls the public transactions endpoint.

## Dependencies

- Elite Intel desktop API reachable from the cloud only when the connector is enabled.
- Owner-provided real plan list and print rates before production.

## Success Criteria

- [ ] A top-up placed on a phone appears on the agent in under 3 s and is never processed twice.
- [ ] A print job with a PDF shows the counted pages and price before paying.
- [ ] Stopping the agent, placing an order and restarting it delivers the order exactly once.
- [ ] The operator, not the agent, completes every order.
- [ ] `docs/demo.html` opens as a guided experience driven by one entry button.
- [ ] `docs/prdElite.pdf` compiles from `docs/prdElite.tex`.
