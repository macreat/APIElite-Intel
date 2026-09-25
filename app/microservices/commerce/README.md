# commerce

FastAPI service behind the Elite storefront, the staff console and the shop agent.

## Run

```bash
python -m venv .venv && .venv/bin/pip install -r requirements.txt
cp env.example .env   # point DATABASE_URL at a database; SQLite works for local runs
.venv/bin/uvicorn commerce.main:app --port 9302
```

On start it creates tables, loads the seeds once (139 real products, reference plans and print rates, staff users, the bootstrap agent device) and starts the background sweeps.
Interactive docs live at `/docs`.

## Layout

```
commerce/
├── main.py      app factory, lifespan, router wiring
├── config.py    settings from the environment (see env.example)
├── db.py        async engine, sessions, UTC-aware datetime column type
├── bus.py       in-process event bus with the SPEC event names
├── security.py  bcrypt, JWT (30 s clock leeway), HMAC signed URLs and webhooks
└── modules/     auth, orders, topups, printing, catalog, payments,
                 notifications, agent, admin, connector
```

Rules the code keeps:

- `orders.service.transition()` is the only writer of an order status; every change appends an audit event.
- Modules reach each other through service functions, pre-commit hooks or bus events, never through another module's router.
- The agent can acknowledge an order, but only a result carrying `operator_confirmed: true` can close it.

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgresql+asyncpg://elite:elite@postgres:5432/elite` | Database |
| `JWT_SECRET`, `SIGNING_SECRET`, `WEBHOOK_SECRET` | dev values | Tokens, signed file URLs, payment webhooks |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD`, `OPERATOR_EMAIL` / `OPERATOR_PASSWORD` | dev values | Seeded staff accounts |
| `AGENT_BOOTSTRAP_TOKEN` | empty | Registers "PC mostrador" with this token on first boot |
| `PUBLIC_BASE_URL` | `http://localhost:3300` | Base for signed URLs and checkout links |
| `UPLOAD_DIR`, `RETENTION_DAYS` | `/data/uploads`, `7` | Print files and their retention |
| `PAYMENT_EXPIRY_MINUTES` | `30` | Unpaid online orders are cancelled after this |
| `OTP_DEV_ECHO` | `true` | Returns the OTP in the response for development |
| `ELITE_CONNECTOR_URL`, `ELITE_CONNECTOR_TOKEN` | empty | Elite Intel transactions API; empty disables the connector |
| `ENABLE_BACKGROUND_SWEEPS` | `true` | Expiry, retention and agent resend loops |

## Tests

```bash
.venv/bin/python -m pytest -q
.venv/bin/ruff check . && .venv/bin/ruff format --check .
```

68 tests: one per scenario in `openspec/specs/`, plus unit tests.
Each test boots the real app with its real lifespan on a fresh SQLite file, WebSockets included.
Deprecation warnings and unhandled thread exceptions fail the suite.
