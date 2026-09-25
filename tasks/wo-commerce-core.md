# Work Order WU-2: commerce-core service

ROLE: EXECUTOR. Do the work yourself; do not spawn subagents.

## Read first (source of truth, in this order)
1. `openspec/changes/elite-commerce-mvp/design.md` (module layout, data model, API table, WebSocket protocol, config)
2. Every `openspec/changes/elite-commerce-mvp/specs/*/spec.md` (requirements and scenarios; each scenario becomes a test)
3. `docs/mds/spec.md` (original SPEC v0.1, Spanish)
4. `data/seed_catalog.json`, `data/seed_topups.json`, `data/seed_print_rates.json`
5. Skill: `/home/lnxmacreat/.agents/skills/skills/swDeveloper/SKILL.md`

Reference style (read only, do not modify): `/home/lnxmacreat/wsp/projects/radioSanyo/app/microservices/catalog/` (Dockerfile, pyproject, README, tests layout).

## Deliver
`app/microservices/commerce/` with:
- Python 3.12, FastAPI, SQLAlchemy 2.0 async (asyncpg prod, aiosqlite tests), pydantic v2 + pydantic-settings, PyJWT, bcrypt, pypdf, python-ulid (or equivalent), httpx (connector).
- Package `commerce/` exactly as design "Module Layout". Keep modules decoupled: modules import each other only through service functions or the event bus, never through another module's router.
- `orders.service.transition(...)` is the ONLY writer of `orders.status`.
- All endpoints of the design API table under `/api/v1`, plus `/health` at root AND `/api/v1/health`.
- `/agent/ws` and `/admin/ws` exactly as the WebSocket protocol section. Dispatcher: on `PENDING_OPERATOR` push to the online agent; on `hello` replay all `PENDING_OPERATOR` orders plus `IN_PROGRESS` orders never acked, oldest first; resend unacked dispatches every 30 s; `order.ack` transitions to `IN_PROGRESS` with actor `agent`; `order.result` without `operator_confirmed: true` is rejected with an `error` frame; results deduped by `result_id`; heartbeat updates `last_seen_at`; offline after 45 s.
- Background sweeps in lifespan (asyncio tasks, interval configurable, disabled in tests where needed): payment expiry, file retention, unacked resend.
- Signed URLs: HMAC-SHA256 over `path|exp` with `SIGNING_SECRET`; uploads valid 10 min, agent downloads 5 min, served at `GET /api/v1/agent/files/{upload_id}?exp=&sig=`.
- Upload validation by magic bytes: PDF `%PDF`, PNG `\x89PNG`, JPG `\xFF\xD8\xFF`, DOCX = ZIP `PK\x03\x04` containing `word/document.xml`. Max 25 MB. Nginx will allow 30 MB bodies.
- Page range parser: `"1-3,5"`, empty = all pages; out-of-range -> 422 field `page_range`.
- Sandbox payment: `POST /payments/sandbox/{token}` builds a webhook body, signs it with `WEBHOOK_SECRET`, and runs it through the SAME verification path as `/payments/webhook`.
- Tracking code alphabet: `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, length 6. Pickup code 4 digits.
- Notifications (Spanish, customer-facing): e.g. `PENDING_OPERATOR` "Tu pedido llegó a la tienda.", `IN_PROGRESS` "Un operador está preparando tu pedido.", `COMPLETED` "Recarga exitosa.", `READY_FOR_PICKUP` "Listo para recoger con el código {pickup}.", `FAILED` "No se pudo completar: {reason}.", `CANCELLED` "El pago expiró.".
- Seed on empty tables (idempotent on restart). Staff users from env. If `AGENT_BOOTSTRAP_TOKEN` set, register device "PC mostrador" with that token hashed.
- Connector per spec (`admin-console` last requirement): map service -> Elite Intel category_id: topup -> 1 (Otros) unless `ELITE_CATEGORY_TOPUP` set, print -> 3 (Impresiones), catalog -> 5 (Papelería); run in background task with 3 retries and exponential backoff; log failures; never raise into the order flow.
- CORS allowed for `http://localhost:3300` and `http://localhost:5173`.
- `Dockerfile` (python:3.12-slim, non-root user, healthcheck on `/health`), `requirements.txt`, `pyproject.toml` (ruff config, pytest asyncio mode auto), `env.example`, `README.md` (purpose, run, env table, endpoints, tests).

## Tests
`tests/` with pytest + pytest-asyncio + httpx AsyncClient + Starlette `TestClient` for WebSockets.
One test per scenario in every delta spec (name tests after the scenario), plus unit tests for state machine table, phone normalization, page ranges, pricing, HMAC, tracking codes.
Include: agent offline then reconnect replays two orders in order; duplicate `order.result` applied once; revoked token closed 4401; idempotent create; forged webhook 401; insufficient stock 409; low stock alert; operator 403 on admin CRUD; daily report sums.
Generate test PDFs in-process with pypdf (`PdfWriter().add_blank_page`).

## Done when
- `cd app/microservices/commerce && python -m venv .venv && .venv/bin/pip install -r requirements.txt && .venv/bin/pytest -q` passes with zero warnings you could fix.
- `.venv/bin/ruff check . && .venv/bin/ruff format --check .` clean.
- `docker build -t elite-commerce app/microservices/commerce` succeeds.
- Do NOT touch files outside `app/microservices/commerce/`. Do NOT commit. Never use the em dash character anywhere.

## Report back
Files created, test count and output tail, any deviation from design.md with the reason.
