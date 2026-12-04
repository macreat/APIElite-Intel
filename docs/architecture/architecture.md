# Architecture

How the Elite commerce platform is built, why, and how it grows.
The binding contract is `openspec/specs/`; decisions are recorded in the archived design under `openspec/changes/archive/`.

## Conceptual view

The store sells three things: phone top-ups, printing and stationery.
Today every order is typed by hand at least twice.
The platform moves the typing to the customer, once, and moves the preparation to a machine, while leaving the decision with a person.

| Actor | Wants | Gets |
|---|---|---|
| Customer | Order without queuing or dictating numbers | Four-step top-up, priced print uploads, a cart, live tracking |
| Operator | Less retyping, no mistakes | Orders arrive pre-filled on the shop PC; one click to close |
| Owner | Control and numbers | Catalog, plans, rates, devices, daily report, sales synced to Elite Intel |

Trust model:

- The operator is the only one who can complete a top-up or print job.
- Bemovil credentials live only on the shop PC, inside the browser profile the operator already uses.
- The shop PC accepts no inbound connections.
- Customer files are private, fetched through expiring signed links and deleted after 7 days (Ley 1581 de 2012).

## Logical view

```mermaid
flowchart TB
  subgraph commerce
    AUTH[auth] --- ORD[orders]
    TOP[topups] --> ORD
    PRN[printing] --> ORD
    CAT[catalog] --> ORD
    PAY[payments] -. payment.approved .-> ORD
    ORD -. order.status_changed .-> AGT[agent]
    ORD -. order.status_changed .-> NOT[notifications]
    ORD -. order.status_changed .-> ADM[admin hub]
    ORD -. order.status_changed .-> CON[connector]
    CAT -. stock.low .-> ADM
  end
```

| Module | Owns | Publishes / consumes |
|---|---|---|
| `orders` | Order, audit events, state machine, tracking, expiry | publishes `order.created`, `order.status_changed`; consumes `payment.approved`, `payment.declined` |
| `topups` | Operators, plans, phone validation | creates orders, registers its dispatch payload |
| `printing` | Uploads, pages, rates, quotes, retention, signed downloads | creates orders, registers its dispatch payload |
| `catalog` | Categories, products, cart checkout, stock, alerts | pre-commit hook decrements stock; publishes `stock.low` |
| `payments` | Provider interface, sandbox, webhooks | publishes `payment.approved`, `payment.declined` |
| `agent` | Devices, WebSocket hub, dispatcher, replay, results | consumes `order.status_changed` |
| `admin` | Staff views, live console hub, CRUD, reports | consumes every event above |
| `notifications` | Customer messages per order | consumes `order.status_changed` |
| `connector` | Elite Intel transactions | consumes `order.status_changed` |

Two mechanisms, two guarantees:

- **Pre-commit hooks** run inside the transition's database transaction (stock decrement, pickup-code check), so they succeed or fail with it.
- **Bus events** run after commit and never break the caller; the persisted `order_events` table is the source of truth, so no state is lost if a subscriber fails.

The order state machine is in `diagrams/2-estados.mmd`, the top-up flow in `diagrams/3-flujo-recarga.mmd`, and the offline replay in `diagrams/4-reconexion.mmd`.

## Physical view

| Container | Image | Port | Volume |
|---|---|---|---|
| `elite_frontend` | nginx 1.27 with the Vite build | 3300 | none |
| `elite_commerce` | python 3.12 slim, non-root | 9302 | `uploads` |
| `elite_postgres` | postgres 16 alpine | 5732 | `pgdata` |
| `elite_agent` (profile `agent`) | node 20 alpine, dry-run | none | `agentdata` |

In production the same compose file runs on a VPS behind TLS (Caddy or Let's Encrypt on nginx), and the real agent runs on the shop PC as a Windows service (NSSM) in `desktop` mode.

## Decisions

| Decision | Choice | Why | Revisit when |
|---|---|---|---|
| Topology | Modular monolith with SPEC module boundaries | The real risks are the agent channel and idempotency; one deployable fits one store | A second branch or independent scaling needs appear |
| Gateway | nginx edge; Laravel + Reverb in Phase 1 | The WebSocket protocol is documented so Reverb can take it over | Multiple operators and per-user rate limits |
| Messaging | In-process bus with SPEC event names | Transport swap to Redis Streams keeps contracts | Services are split |
| Persistence | SQLAlchemy async, UTC-aware columns | One event loop for HTTP and WebSockets; identical behaviour on SQLite and PostgreSQL | - |
| Payments | Provider interface, sandbox now | Wompi or Mercado Pago by configuration | Owner picks a gateway |
| Plans | Admin-managed with a reference mark | Scraping Bemovil is fragile and depends on its terms | A distributor API exists |
| Agent safety | Pre-fill only, never submit; results need operator confirmation | Human-in-the-loop is the product's core promise | Never, in Phase 1 |

## Evolution

1. **Pilot**: this stack plus the agent on the shop PC, real plans and rates.
2. **Production**: real gateway, WhatsApp notices, Windows service with tray notifications, Laravel gateway, monitoring and encrypted backups.
3. **Growth**: modules become services along the boundaries above, Redis Streams replaces the in-process bus.
