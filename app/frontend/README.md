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

Process printing: paper, the four inks and registration marks, shared with `docs/demo.html`.
Tokens are in `src/styles/tokens.css`; there is no UI kit.

## Run

```bash
npm ci
npm run dev        # http://localhost:5173, proxies /api and WebSockets to localhost:9302
npm run lint && npm run typecheck && npm test && npm run build
```

In Docker, `nginx.conf` serves the build, proxies `/api`, `/health`, `/agent/ws` and `/admin/ws` to `commerce`, and allows 30 MB uploads.
