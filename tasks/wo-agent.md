# Work Order WU-3: local agent

ROLE: EXECUTOR. Do the work yourself; do not spawn subagents.

## Read first
1. `openspec/changes/elite-commerce-mvp/design.md` sections "WebSocket Protocols" and "Agent (`app/agent`)"
2. `openspec/changes/elite-commerce-mvp/specs/agent-channel/spec.md` and `specs/topups/spec.md`
3. `docs/mds/spec.md` section 10 (Spanish)
4. Skill: `/home/lnxmacreat/.agents/skills/skills/swDeveloper/SKILL.md`

## Deliver
`app/agent/` Node.js 20+ TypeScript (ESM), dependencies: `ws`, `zod` (message validation). `playwright` as an OPTIONAL dependency loaded with dynamic import only in `desktop` mode; `clipboardy` optional likewise.
Files exactly per design layout. Behaviour:
- Outbound only. Never create an HTTP server or listen on a port.
- `hello` with token on open; wait for `welcome`; heartbeat every `heartbeat_interval_s` (default 15).
- Reconnect with exponential backoff 1 s to 30 s with full jitter; reset on `welcome`.
- `order.dispatch`: if `idempotency_key` already processed or in progress, re-send `order.ack` only and do not run the executor again; else persist key, send `order.ack`, run executor for `service`.
- Executors:
  - `topup` desktop: Playwright `launchPersistentContext(DATA_DIR/browser-profile, {headless:false})`, goto `BIMOVIL_URL` (default `http://localhost:3300/sandbox/bimovil`), fill selectors from `BIMOVIL_SELECTORS` JSON (default `{"operator":"#operator","phone":"#phone","amount":"#amount"}`; operator is a `<select>`; select by value = operator slug). NEVER click submit. On any failure: copy `operador numero valor` text to clipboard (if clipboardy available) and log a clear message.
  - `print` desktop: download each `download_url` to `DATA_DIR/prepared/<order_id>/`; DOCX converted with `soffice --headless --convert-to pdf` if found on PATH; on Windows open `SumatraPDF.exe -print-dialog <file>` if found, else open with the OS default app (`start`/`open`/`xdg-open`).
  - `catalog`: log the pick list and write `pick-list.txt` in prepared dir.
  - `dry-run` mode (default when `AGENT_MODE` unset or `dry-run`): do the downloads and pick list, log the Bimovil pre-fill it WOULD do, no browser.
- Operator decision: when `process.stdin.isTTY`, prompt per order `[c] completar  [l] listo para recoger  [f] fallida` (only offer valid terminals per service: topup c/f, print and catalog l/f); `f` asks for a reason. Send `order.result` with `result_id` uuid, `operator_confirmed: true`. Without TTY, the operator closes orders from the admin console; the agent only logs.
- Outbox: unsent `order.result` persisted in `DATA_DIR/outbox.json` (atomic write: temp file + rename), flushed after `welcome`, removed on `order.result.accepted`.
- Structured console logs with timestamps; never log the device token.
- `package.json` scripts: `build` (tsc), `start` (node dist/index.js), `dev` (tsx), `test` (vitest run), `typecheck` (tsc --noEmit), `lint` (tsc --noEmit is fine if no eslint).
- `Dockerfile` (node:20-alpine, non-root, runs dry-run), `env.example`, `README.md` (purpose, install as Windows service with NSSM example, env table, protocol summary, safety guarantees).

## Tests (vitest)
Backoff bounds and jitter; store atomic persistence and reload; duplicate dispatch only re-acks; result carries operator_confirmed; outbox flush after welcome and removal on accepted (use an in-process `ws` WebSocketServer in the TEST only).

## Done when
`cd app/agent && npm install && npm run typecheck && npm test && npm run build` all pass.
Do NOT touch files outside `app/agent/`. Do NOT commit. Never use the em dash character anywhere.

## Report back
Files, test output tail, deviations with reasons.
