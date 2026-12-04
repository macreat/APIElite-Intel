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
| `/conocenos` | Customer | Virtual tour: the scroll walks a silent video from the street, through the glass door, to the counter, then introduces who attends |
| `/admin/*` | Staff | Live queue, catalog, plans, rates, agent devices, daily report |
| `/sandbox/bimovil` | Agent | Practice form with the default Bemovil selectors |

All HTTP lives in `src/api/`, typed against the `commerce` schemas.
The staff queue listens to `/admin/ws` and reconnects with backoff.

## Conócenos media

The owner's originals live in `docs/images/meetUs` (`videoPuntoFisico.mp4`, `TiendaConPersonal.jpeg`, `personal.jpeg`).
`scripts/build-conocenos.sh` turns them into `public/conocenos/` and needs ffmpeg with libvidstab, libx264, libvpx-vp9 and libwebp.
It stabilizes the walk, removes the camera person's arm opening and closing the door (the camera crosses the glass "like a ghost" with a dissolve), drops the sound, and encodes at 30 fps with a keyframe every 6 frames so scroll scrubbing stays smooth.
It also writes the first and last frames, the shop photo without most of the ceiling, and the square portrait.
Re-run it when the originals change; the cut points (8.95 s to 11.4 s and 12.4 s to 13.5 s) belong to the current recording.

The `/conocenos` page downloads the whole video before scrubbing (seeking a half-buffered stream stutters on phones), eases the video time toward the scroll position every frame on top of Lenis, and falls back to a plain muted video with controls when the visitor prefers reduced motion.
The staff photo and name set in the console (Ajustes, Contenido) override the bundled portrait and the "Nuestra asesora" fallback.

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
