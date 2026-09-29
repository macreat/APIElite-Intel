# frontend

React 19 + TypeScript + Vite single-page app, and the nginx edge that serves it.

## Screens

| Route | Who | What |
|---|---|---|
| `/` | Customer | The three services and a first-visit discovery tour |
| `/recargas` | Customer | Top-up in four steps |
| `/impresiones` | Customer | Upload, live quote, pickup code |
| `/tienda`, `/tienda/:id`, `/carrito` | Customer | Catalog, product, cart and pickup order |
| `/pago/:token` | Customer | Sandbox payment page |
| `/pedido/:tracking` | Customer | Live order tracking |
| `/cuenta` | Customer | Phone + OTP sign-in and order history |
| `/admin/*` | Staff | Live queue, catalog, plans, rates, agent devices, daily report |
| `/sandbox/bimovil` | Agent | Practice form with the default Bimóvil selectors |

All HTTP lives in `src/api/`, typed against the `commerce` schemas.
The staff queue listens to `/admin/ws` and reconnects with backoff.

## Visual system

The Elite Intel design system, shared with the desktop app in `repository/elite-intel`.

- `src/styles/tokens.css` ports Elite Intel's `tailwind.config.cjs` one to one (`navy.900` becomes `--navy-900`, `mint.600` becomes `--mint-600`).
- `src/styles/global.css` keeps Elite Intel's component names: `card`, `btn-primary`, `btn-secondary`, `btn-danger`, `field`, `label`.
- Inter is loaded explicitly, icons come from `lucide-react`, and the brand is the three-hexagon mark with the ELITE INTEL wordmark (`src/components/brand/Brand.tsx`).
- Staff pages mirror Elite Intel's shell (centered brand, pill navigation, KPI cards, filter and table cards) and its eye toggle that hides amounts.
- Phones get a bottom tab bar; the home page opens an order by tracking code.
- `/sandbox/bimovil` is deliberately unbranded and light: it stands in for a third-party portal.

`npm test` runs `scripts/check-contrast.mjs` first: every text and status pair must meet WCAG AA, and field borders 3:1.
Four places where Elite Intel itself falls short (CSS `zoom`, white text on mint, unloaded Inter, `white/10` field borders) are intentionally not copied; see `openspec/changes/archive/2026-09-29-elite-design-integration/verify-report.md`.

## Run

```bash
npm ci
npm run dev        # http://localhost:5173, proxies /api and WebSockets to localhost:9302
npm run lint && npm run typecheck && npm test && npm run build
```

In Docker, `nginx.conf` serves the build, proxies `/api`, `/health`, `/agent/ws` and `/admin/ws` to `commerce`, and allows 30 MB uploads.
