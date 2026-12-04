# Exploration: Elite Commerce MVP

## Question

How do we turn SPEC v0.1 (`docs/mds/spec.md`) into a runnable MVP, a client-facing immersive demo and a PRD, without losing the one principle that makes the product safe: no top-up and no print job is executed without an operator confirming it?

## Current State (verified 2026-09-25)

- This repository held only `docs/mds/spec.md` (SPEC v0.1, draft, Spanish) and a license.
- The business already runs **Elite Intel**, a local desktop BI app (FastAPI + React + SQLite + Electron) at `eliteSystem/repository/elite-intel`.
- That app exposes `POST /api/v1/transactions` with `occurred_at`, `transaction_type` (`INCOME` | `EXPENSE`), `category_id`, `description`, `amount`, `quantity`, `product_id`, `notes`.
- Its income categories already include `Impresiones`, `Fotocopias`, `Papelería`, `Accesorios` and `Internet`, which is the exact destination for the SPEC §11 connector.
- The real price list `PRECIOS_PRODUCTOS_PAPELERIA.xlsx` holds 148 rows; 139 unique sellable products were exported to `data/seed_catalog.json` using the `VALOR / LOCAL` column (invoice cost and margin are deliberately excluded).
- There is no public data for top-up plans or print rates; the MVP seeds reference values and marks them `reference: true` so a demo figure is never mistaken for a quote.

## Problem Decomposition

| Concern | SPEC source | What makes it hard |
|---|---|---|
| Order lifecycle | §6.4, RNF-07, RNF-08 | One state machine shared by three services, idempotent, audited |
| Cloud to shop PC | RNF-02, RNF-04, §10 | PC exposes no ports; delivery under 3 s; must survive the PC being offline |
| Top-ups | RF-REC-01..08 | Bemovil has no API; automation must stop short of the final click |
| Printing | RF-IMP-01..07 | Page counting, pricing, private files that expire |
| Catalog | RF-CAT-01..05 | Real products, stock decrement, low-stock alerts |
| Admin | RF-ADM-01..07 | Real-time queue, agent heartbeat, roles |

## Approaches Compared

| Approach | Pros | Cons | Effort |
|---|---|---|---|
| A. Seven FastAPI microservices + Laravel gateway + Reverb, exactly as §6 | Matches the target architecture on day one | Seven deployables, a broker and a PHP gateway before a single customer order exists; operational cost the store cannot absorb yet | High |
| B. Modular monolith `commerce-core` with one module per §6.3 service, spec event names on an in-process bus, nginx edge | One deployable; boundaries and event contracts identical to §6.3, so extraction is a transport change | Gateway concerns (rate limit, auth) live in FastAPI middleware until Phase 1 | Medium |
| C. Static clickable prototype only | Fastest | Proves nothing about the agent, idempotency or real-time delivery, which are the real risks | Low |

## Recommendation

Approach **B**.
The risks that can kill this product are the agent channel, idempotency and the human-in-the-loop step, not the number of containers.
B proves all three end to end while keeping every §6.3 boundary as a Python package with its own tables and events, so Phase 1 extracts services without rewriting contracts.
The Laravel gateway and Reverb enter in Phase 1 when auth, rate limiting and multiple operators justify them (resolves SPEC §15 decision 2 as "deferred, not rejected").

## Differentiator Requested by the Client

Previous proposals (Radio Sanyo, La Villa) were long scrolling pages.
This one MUST be a guided, interactive journey: the visitor presses one button and plays each role in turn (customer, cloud, operator), unlocking each part of the platform by doing it.
The same guided mode ships inside the MVP storefront as a first-visit discovery tour.

## Risks Found

| Risk | Impact | Note |
|---|---|---|
| Bemovil terms of use and selector drift | High | Agent pre-fills only, never confirms; clipboard fallback; daily smoke test |
| Operator PC offline | High | Orders queue in the cloud (RNF-01) and replay on reconnect in order |
| Plan catalog accuracy | Medium | Admin-maintained plans flagged `reference` until the owner loads real ones |
| WhatsApp Business API cost | Low | Web notifications in the MVP; WhatsApp in Phase 1 |

## Ready for Proposal

Yes.
