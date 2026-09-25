# Work Order WU-4: storefront, admin console, practice Bimovil

ROLE: EXECUTOR. Do the work yourself; do not spawn subagents.

## Read first
1. `openspec/changes/elite-commerce-mvp/design.md` (API table, Frontend section, Visual system, WebSocket admin protocol)
2. Specs: `specs/topups`, `specs/print-jobs`, `specs/catalog`, `specs/payments`, `specs/admin-console`, `specs/guided-discovery`, `specs/order-lifecycle`
3. `docs/mds/spec.md` (Spanish, business context)
4. Skills: `/home/lnxmacreat/.agents/skills/skills/swDeveloper/SKILL.md` and `/home/lnxmacreat/.agents/skills/skills/frontend-design/SKILL.md`

The backend (`app/microservices/commerce`) is being built in parallel from the same design; code strictly against the design API table. Put all HTTP in `src/api/` with typed functions so a contract mismatch is a one-file fix.

## Stack
React 19 + TypeScript (strict) + Vite + React Router 7. No UI kit, no Tailwind: plain CSS with the design tokens as custom properties in `src/styles/tokens.css`. Font: Archivo from Google Fonts with the width axis (`family=Archivo:wdth,wght@62..125,100..900`). Vitest + Testing Library for unit tests. ESLint (typescript-eslint flat config).
Vite dev proxy: `/api` and `/admin/ws` to `http://localhost:9302` (ws: true).
Production: multi-stage `Dockerfile` (node:20-alpine build, nginx:1.27-alpine serve) with `nginx.conf`: SPA fallback, `client_max_body_size 30m`, proxy `/api/` and `/health` to `http://commerce:9302`, WebSocket upgrade for `/agent/ws` and `/admin/ws` to `commerce:9302` with long read timeout, gzip, cache headers for hashed assets.

## Language and copy
All UI copy in Spanish (Colombia), second person "tú", sentence case, plain verbs. Money as `$15.000` (es-CO, no decimals). Buttons say exactly what happens ("Pagar en la tienda", "Enviar a imprimir", "Marcar como completada"). Errors say what happened and how to fix it. Every plan, rate or price with `reference: true` shows a small "valor de referencia" note. Code identifiers and comments in English.

## Visual direction (follow closely; this is the brand)
Tokens (exact): `--paper #F3F5F7`, `--sheet #FFFFFF`, `--key #23264A`, `--cyan #0093D0`, `--magenta #CF0A6E`, `--yellow #FFC400`, `--rule #CBD2DA`, `--muted #5A6079`. Yellow is never text on paper; use it as fill behind key-colored text.
The subject is a print-and-top-up counter: paper, process inks, registration marks. Structure devices (thin rules, crop-mark corners, a small registration mark) only frame the active ticket or step, never decorate everything.
Headlines: Archivo width 125, weight 800, tight leading. Signature effect (use in the hero and the order confirmation ONLY): headline rendered with cyan/magenta/yellow offset text-shadows ("out of register") that animate into register (offsets to 0) when an order is confirmed; respect `prefers-reduced-motion`.
Avoid: identical rounded cards everywhere, generic soft shadows, gradient washes, ALL CAPS labels, "→" in button text, emoji, middle-dot meta strings. Radius: 2px for tickets and inputs, pill only for status chips. Mobile-first at 360-390 px, 16 px side gutter, no horizontal scroll; visible focus rings (2px cyan); tap targets 44 px.
Order status chips: PENDING_OPERATOR yellow fill, IN_PROGRESS cyan outline, COMPLETED/READY_FOR_PICKUP/DELIVERED cyan fill, FAILED/CANCELLED magenta, with Spanish labels (Esperando operador, En preparación, Completada, Lista para recoger, Entregada, Fallida, Cancelada, Esperando pago, Reembolsada).

## Screens
Customer:
- `/` Home: hero naming the promise ("Pide desde tu celular. Nosotros lo dejamos listo en el mostrador." or better), three service entries (Recargas, Impresiones, Papelería), how it works in 3 steps (this IS a sequence), store pickup info. Header: logo wordmark "Elite", nav, cart count, "Descubre cómo funciona".
- `/recargas`: 4 steps max (RNF-10) with a step indicator: operator (logo-colored tiles using operator color as a thin bar, not full fill), number (big numeric input, `inputmode=numeric`, live validation, formatted `300 123 4567`), plan (tabs recarga/paquete; list with amount, validity, data), confirm and pay (online or "Pagar en la tienda"). Result: ticket-style confirmation with tracking code and link to `/pedido/:tracking`.
- `/impresiones`: dropzone + file picker (multiple), per-file row with detected pages, copies stepper, page range, color toggle, size carta/oficio, duplex; live quote via `POST /print-jobs/quote` (debounced); total; name and phone; pay. Confirmation shows pickup code big.
- `/tienda`: search, category chips, in-stock toggle, product grid (no photos exist: render a typographic tile using the product name initials and the category color derived from the 4 inks, not a fake image), pagination; `/tienda/:id` detail; cart persisted in localStorage (try/catch); `/carrito` with quantities, total, checkout form.
- `/pago/:token`: sandbox checkout page clearly labelled "Pasarela de prueba" with Aprobar / Rechazar.
- `/pedido/:tracking`: live tracking (poll 3 s, stop at terminal), vertical timeline of events with times, notifications, pickup code, masked phone.
- `/cuenta`: phone + OTP login (show dev code when API returns it), my orders.
Staff:
- `/admin/login`: email + password.
- `/admin`: live queue via `/admin/ws` (reconnect with backoff; show a connection indicator), filters by service and status, age counter per order, orders over 10 min in PENDING_OPERATOR highlighted in magenta, agent status bar (online/offline + last heartbeat, relative time), low-stock alerts; order detail drawer with payload (topup: operator, phone, plan; print: files with download not needed; catalog: items) and the valid next actions only (FAILED asks for reason; DELIVERED asks for pickup code). Use a dense, calm operational layout here (table on desktop, stacked tickets on mobile).
- `/admin/catalogo`, `/admin/planes`, `/admin/tarifas`: tables with inline edit, create, activate/deactivate (admin only; operators see a clear "Solo administradores" state).
- `/admin/agente`: device list, issue token (show once with copy button), revoke, status.
- `/admin/reportes`: date picker, sales per service, failed orders with reasons, median attention minutes. Simple bars in CSS, no chart lib.
Practice:
- `/sandbox/bimovil`: standalone page (no store header) styled as a neutral generic top-up portal, banner "Página de práctica. No es Bimóvil y no hace recargas reales." with a form: `select#operator` (values claro, movistar, tigo, wom), `input#phone`, `input#amount`, and a submit button that only shows "Simulación: aquí el operador confirmaría en Bimóvil.".
Guided tour (`specs/guided-discovery` second requirement): first-visit overlay "Descubre cómo funciona" that highlights, in place, the three service entries one at a time with short copy and a next/skip control, then invites to try a top-up; remembered in localStorage; re-openable from header.

## Tests
Vitest: money formatting, phone normalization/validation, page range text validation, status label map, cart reducer, idempotency key reuse on retry in the API client.

## Done when
`cd app/frontend && npm install && npm run lint && npm run typecheck && npm test && npm run build` pass, and `docker build -t elite-frontend app/frontend` succeeds.
Do NOT touch files outside `app/frontend/`. Do NOT commit. Never use the em dash character anywhere, including UI copy.

## Report back
Routes implemented, test output tail, any API assumption that is not literally in design.md.
