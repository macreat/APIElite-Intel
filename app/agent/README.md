# Elite Commerce Local Agent

## Purpose

This is the local agent that runs on the business PC.
It connects outbound to the commerce backend over a WebSocket and receives orders that need a human operator to act on a physical device: sending a top-up through Bemovil, or printing a document.
It never listens on a port and never exposes an HTTP server.
The agent prepares work for the operator; it never submits payment forms or clicks "confirm" on any provider.
Every order still needs an explicit operator decision before it is marked complete.

## Install

```bash
npm install
npm run build
```

The agent reads its configuration from environment variables only; it does not load a `.env` file. `env.example` lists them; export them in the shell, the service definition or the start script.

Run in development with hot reload:

```bash
npm run dev
```

Run the compiled build:

```bash
npm start
```

## Install as a Windows service (NSSM)

> **Only for `dry-run` mode.** A Windows service runs in session 0, which has no desktop, so in `desktop` mode the Bemovil window would never appear to the operator.
> For `desktop` mode, start the agent with the operator's Windows session through Task Scheduler ("At log on", "Run only when user is logged on"); see `docs/DEPLOY.md`, step 8.

The agent is a long-running Node.js process, so on the business PC it should run as a Windows service that restarts automatically if the PC reboots.

1. Download [NSSM](https://nssm.cc/) and place `nssm.exe` somewhere on `PATH`.
2. Build the agent once: `npm install && npm run build`.
3. Install the service:

   ```powershell
   nssm install EliteAgent "C:\Program Files\nodejs\node.exe" "C:\path\to\app\agent\dist\index.js"
   nssm set EliteAgent AppDirectory "C:\path\to\app\agent"
   nssm set EliteAgent AppEnvironmentExtra ^
     ELITE_SERVER_URL=wss://commerce.example.com/agent/ws ^
     ELITE_DEVICE_TOKEN=<device-token> ^
     AGENT_MODE=desktop ^
     DATA_DIR=C:\EliteAgent\data
   nssm set EliteAgent AppStdout C:\EliteAgent\logs\agent.out.log
   nssm set EliteAgent AppStderr C:\EliteAgent\logs\agent.err.log
   nssm start EliteAgent
   ```

4. Before installing the service, log in to Bemovil once in the persistent browser profile at `DATA_DIR\browser-profile` so the session is already authenticated when the service runs headful automation.
5. Use `nssm restart EliteAgent` after rotating the device token or changing selectors.

## Configuration

| Variable | Default | Description |
|---|---|---|
| `ELITE_SERVER_URL` | `ws://localhost:3300/agent/ws` | WebSocket URL of the commerce backend agent channel |
| `ELITE_DEVICE_TOKEN` | (empty) | Device token issued by an admin via `POST /api/v1/admin/agent-devices`. Never logged. |
| `AGENT_MODE` | `dry-run` | `dry-run` (no browser automation, safe default) or `desktop` (runs Playwright and opens real print dialogs) |
| `BIMOVIL_URL` | `http://localhost:3300/sandbox/bimovil` | Page the top-up executor opens in desktop mode |
| `BIMOVIL_SELECTORS` | `{"operator":"#operator","phone":"#phone","amount":"#amount"}` | JSON map of CSS selectors for the Bemovil form; `operator` must be a `<select>`, matched by value equal to the operator slug |
| `DATA_DIR` | `./data` | Folder for the processed-key store, the result outbox, the Playwright browser profile, and prepared files |

## Protocol summary

The agent speaks JSON text frames over `/agent/ws`:

```
agent  -> {"type":"hello","token":"...","agent_version":"0.1.0"}
server -> {"type":"welcome","device_id":"...","heartbeat_interval_s":15}
server -> {"type":"order.dispatch","order_id":"...","service":"topup","payload":{...},"idempotency_key":"...","issued_at":"..."}
agent  -> {"type":"order.ack","order_id":"...","idempotency_key":"..."}
agent  -> {"type":"heartbeat","at":"..."}
agent  -> {"type":"order.result","result_id":"uuid","order_id":"...","status":"COMPLETED","reason":null,"operator_confirmed":true}
server -> {"type":"order.result.accepted","result_id":"uuid","order_id":"..."}
server -> {"type":"error","code":"...","message":"..."}
```

On open, the agent sends `hello` and waits for `welcome` before doing anything else.
It sends a `heartbeat` every `heartbeat_interval_s` seconds (15 by default).
If the connection drops, it reconnects with exponential backoff from 1 second up to 30 seconds, with full jitter, and resets the backoff every time it receives a fresh `welcome`.
A dispatched order is always acknowledged with `order.ack`.
If the same `idempotency_key` arrives again, whether it is already fully processed or still in progress, the agent re-sends `order.ack` only and does not run the executor a second time.
Any `order.result` that could not be sent immediately is kept in a local outbox and flushed as soon as the socket reconnects and receives `welcome`; it is removed from the outbox only after the server confirms with `order.result.accepted`.

## Safety guarantees

- The agent only opens outbound connections. It never starts an HTTP server or listens on any port.
- The top-up executor pre-fills the Bemovil form and never clicks the final confirm button. A human operator always performs the actual submission.
- If browser automation fails for any reason, the agent copies "operador numero valor" to the clipboard (when available) and logs a clear message so the operator can complete the top-up by hand.
- Bemovil credentials live only in the operator's already-authenticated browser profile on the business PC; the agent never receives or stores them.
- An order only reaches a terminal state (`COMPLETED`, `READY_FOR_PICKUP`, or `FAILED`) through an explicit operator decision. Every `order.result` the agent sends carries `operator_confirmed: true`.
- The device token is never written to logs.
- Unsent results survive a restart: they are persisted to `DATA_DIR/outbox.json` with an atomic write (temp file plus rename) and are never silently dropped.
- In `dry-run` mode (the container default) the agent never launches a browser. It still downloads and prepares files so the flow can be demonstrated end to end, and the operator closes orders from the admin console instead of a local prompt.

## Bemovil smoke test

SPEC §14 asks for a daily smoke test of the Bemovil flow, because any change to its HTML breaks the selectors.
`test/bimovil.smoke.test.ts` runs the real desktop executor against a live form, fills two consecutive top-ups in their own tabs, checks every field, and fails if the form was ever submitted.

```bash
# Against the practice page of the running stack
BIMOVIL_SMOKE_URL=http://localhost:3300/sandbox/bimovil npm test
```

On the shop PC, point `BIMOVIL_SMOKE_URL` at the real Bemovil form (with the operator's session open) and schedule it daily; a failure means `BIMOVIL_SELECTORS` needs updating before customers are affected.
Without `BIMOVIL_SMOKE_URL` the test is skipped, so CI stays hermetic.

The executor keeps one browser for the whole session and opens a tab per order: a persistent profile can only be opened once, and the operator keeps every pending top-up in view.
