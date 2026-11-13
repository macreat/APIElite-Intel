# Work order: interactive services, cookie consent, cinematic intro

Frozen spec for two executors working in parallel.
Executor A owns the platform pieces, Executor B owns the home experience.
Never edit a file owned by the other executor.

## Context

- Repo: `APIElite-Intel` (FastAPI `app/microservices/commerce`, React 19 + Vite `app/frontend`, Playwright E2E in `tests/e2e`).
- The home (`app/frontend/src/pages/customer/Home.tsx`) is an immersive scroll experience: GSAP + ScrollTrigger + Lenis (`src/experience/motion.ts`), a Three.js line logo (`src/experience/HexScene.tsx`), hexagon frames drawn on scroll (`src/experience/HexFrame.tsx`), styles in `src/styles/experience.css`.
- Visual identity: Elite Intel. Navy background, mint lines (`--mint-500 #2dd4bf`, `--mint-600 #00d4aa`), dim blue `#2b6cb0`, pointy-top hexagons, everything drawn as thin lines (stroke, no fills except navy). Tokens live in `src/styles/tokens.css`. Font Inter, icons `lucide-react`.
- UI copy is neutral Spanish using "tú". Code, comments and identifiers in English. Never use the em dash character anywhere.
- Every animation must have a `prefers-reduced-motion` path where content is fully visible and usable without motion (`useReducedMotion()` from `src/experience/motion.ts`; the home root gets `.xp--still`).
- Stack runs with `WEB_PORT=80 docker compose up -d` (site at http://localhost). Rebuild one service with `WEB_PORT=80 docker compose up -d --build --no-deps frontend` (or `commerce`).

## Shared contracts (already written by the coordinator, do not change their API)

- `src/api/store.ts`: `getStoreContact(): Promise<{ whatsapp: string | null }>` calling `GET /api/v1/store/contact`.
- `src/hooks/useStoreContact.ts`: `useStoreContact()` returns `{ whatsapp }` (null until loaded or when unset).
- `src/lib/whatsapp.ts`: `whatsappLink(number, text)` builds a `https://wa.me/...` link.
- `src/lib/introSignal.ts`: `markIntroPlaying()`, `markIntroDone()`, `isIntroPlaying()`, `whenIntroDone(cb) => cleanup`.
- Recargas deep link: `/recargas?operador=<operator id>` (ids from `GET /api/v1/topups/operators`: `claro`, `movistar`, `tigo`, `wom`).
- First-visit order on the home: intro first, then the cookie consent dialog.
- E2E helper (A writes it in `tests/e2e/conftest.py`): `skip_first_visit(context)` adds an init script that stores an accepted consent and marks the intro as seen for the session. The default `page` fixture applies it, so existing journeys are not interrupted.
- Storage keys: consent `elite:consent` (localStorage, JSON `{ "version": 1, "functional": bool, "at": iso }`), intro `elite:intro:seen` (sessionStorage, value `"1"`).

## Executor A: platform

Owned files: everything under `app/microservices/commerce/`, `docker-compose.yml`, `docker-compose.prod.yml`, `docs/DEPLOY.md`, `src/lib/consent.ts`, `src/components/consent/*`, `src/styles/consent.css`, `src/pages/customer/Cookies.tsx`, `src/App.tsx`, `src/components/layout/SiteFooter.tsx`, `src/components/layout/SiteLayout.tsx`, `src/state/TourContext.tsx`, `src/state/AmountPrivacy.tsx`, `src/pages/customer/Recargas.tsx`, `src/pages/customer/Impresiones.tsx`, `tests/e2e/conftest.py`, `tests/e2e/test_consent.py`, new backend tests, new frontend unit tests for these files.

1. Store contact endpoint.
   - Setting `store_whatsapp: str | None` in `commerce/config.py`, env `STORE_WHATSAPP`.
   - Normalize to digits only; empty string means unset; a value with fewer than 10 or more than 15 digits is rejected at startup with a clear error.
   - New public router `GET /api/v1/store/contact` returning `{"whatsapp": "<digits>" | null}`, registered like the other routers.
   - Compose files pass `STORE_WHATSAPP: ${STORE_WHATSAPP:-}` to commerce. Document the variable in `docs/DEPLOY.md` (one sentence per line).
   - Pytest coverage: unset, set with spaces and `+`, invalid length.
2. Cookie consent, modelled on Salud Inteligente's `CookieConsent.tsx` + `lib/consent.ts` (reference files: `/home/lnxmacreat/wsp/projects/APIS/APISupplies/repo/salud-inteligente/app/frontend/src/components/CookieConsent.tsx` and `.../src/lib/consent.ts`), restyled in the Elite identity.
   - `lib/consent.ts`: `readConsent()`, `saveConsent({ functional })`, `functionalAllowed()`, dispatches `elite:consent-change`; never throws (storage may be blocked).
   - Categories: "Necesarias" (always on: carrito, sesión, esta elección, el pedido en curso) and "Funcionales" (recordar que ya viste el recorrido guiado y tu preferencia de ocultar montos). No analytics, no advertising, say so plainly.
   - Gate the functional writes: `TourContext` only persists `elite:tour:seen` and `AmountPrivacy` only persists its preference when `functionalAllowed()`; they still work in memory otherwise.
   - Dialog: centered card, `role="dialog"`, `aria-modal="true"`, labelled title "Tu privacidad", navy card with a 1px `--field-border` line, the Elite hexagon mark (`BrandMark` from `src/components/brand/Brand.tsx`) drawing in with a short stroke animation, short copy, link "Política de cookies" to `/cookies`, buttons "Aceptar todas" (primary), "Solo necesarias", "Preferencias" (switch rows like Salud's, `role="switch"`). Focus moves into the dialog when it opens and returns afterwards; Escape does not dismiss a first-time choice.
   - Footer of the card: "Diseñado y mantenido por" plus `/brand/macreat.webp` (already in `public/brand/`, white script on transparent, 480x191) linking to `https://github.com/Macreat` in a new tab with `rel="noopener noreferrer"`, alt "Macreat".
   - It opens on first visit on any page, but on the home it waits for the intro: use `whenIntroDone` before opening.
   - Reopening: a "Preferencias de cookies" button in `SiteFooter` (and the `/cookies` page) dispatches `elite:open-cookies`. No floating button (the phone tab bar owns the bottom edge).
   - `Cookies.tsx`: plain policy page listing exactly what is stored (look up every storage key in `src/` and list them truthfully), route `/cookies` in `App.tsx`.
   - Mount the dialog once in `SiteLayout`. Styles in `src/styles/consent.css`. Reduced motion: no pop-in, no drawing.
3. Recargas deep link: on `/recargas?operador=<id>`, once operators load, preselect that operator and open the "Número" step directly. Unknown id: stay on step "Operador" with nothing selected. Going back still works.
4. Impresiones WhatsApp option: when `useStoreContact().whatsapp` is set, show under the upload area a secondary line "¿Prefieres WhatsApp? Envíanos el archivo y lo dejamos listo." with a button-link "Enviar por WhatsApp" (`whatsappLink(number, "Hola, quiero imprimir un archivo.")`, new tab). Hidden when no number is configured.
5. E2E.
   - `conftest.py`: add `skip_first_visit(context)` and apply it in the `page` fixture.
   - `tests/e2e/test_consent.py` with a fresh context (no `skip_first_visit`): the dialog appears on `/tienda`; "Solo necesarias" closes it and it stays closed after reload; reopening from the footer works and "Preferencias" shows both switches; the macreat signature links to GitHub; on `/` (normal motion) the dialog only appears after the intro is gone (the intro may not exist yet while B works; assert the dialog becomes visible within 8 s and that no element `.intro` is visible at that moment).
   - A test for `/recargas?operador=movistar` landing on the number step with Movistar chosen.
6. Gates: `npm run lint`, `npx tsc -b --noEmit`, `npm test`, `npm run build` in `app/frontend`; `pytest` in `app/microservices/commerce` (look in the repo README for how tests run); the full E2E suite against the rebuilt stack: `CHROMIUM_PATH=$(ls ~/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell | head -1) E2E_BASE_URL=http://localhost tests/e2e/.venv/bin/python -m pytest -q -p no:cacheprovider tests/e2e`. B works on the home at the same time, so a failure inside `test_experience.py` may be B's work in progress; report it rather than editing B's files.

## Executor B: home experience

Owned files: `src/pages/customer/Home.tsx`, `src/experience/*` (including the new files below), `src/styles/experience.css`, `src/components/layout/SiteHeader.tsx` and `src/components/layout/TabBar.tsx` (only to add `data-cart-target` to the cart links), `tests/e2e/test_experience.py`, unit tests for new experience helpers, unused assets in `public/experience/`.

Direction: the three references are hydroflowdrink.com (giant product object, spec sheets, grid paper), revvideoproductions.com (cinematic, tilted cards, camera moves) and essentiasafari.com (logo-drawing preloader, arch mask reveal, thin lines).
Each service becomes a small interactive machine drawn in Elite's line language: mint strokes on navy, stroke-dash drawing, hexagon geometry.
The scenes replace the three product photos inside the service stages (`phone`, `printer`, `stationery` images and their `-sm` variants become unused: delete them; keep `counter`).
All SVG scenes are `aria-hidden`; every action is a real `<button>` or `<Link>` with a clear name.
Keep `id="tour-target-recargas" | "tour-target-impresiones" | "tour-target-tienda"` on each service's primary CTA (the discovery tour points at them).

1. Cinematic intro (replace `Preloader.tsx` with `Intro.tsx`).
   - Once per browser session (`elite:intro:seen` in sessionStorage), never under reduced motion.
   - Call `markIntroPlaying()` synchronously before the first paint (in the state initializer or a layout effect) and `markIntroDone()` when it ends, is skipped, or is not shown at all.
   - Sequence, about 2.8 s total:
     1. A honeycomb of thin dim lines (about three rings of hexagons around the center) draws outward ring by ring.
     2. The Elite mark draws in the center (the three logo paths from the current `Preloader.tsx`), then its node pops.
     3. Bottom left the wordmark "ELITE INTEL" reveals letter by letter, bottom right a three-digit counter runs `000` to `100` in tabular numbers, a 1px mint progress line runs along the bottom edge.
     4. Iris reveal: a full-viewport SVG where the navy layer has a mask with a hexagon hole that scales from the logo size to beyond the viewport corners, with a mint outline following the hole's edge; the grid and logo fade as it opens, revealing the hero underneath.
   - After the intro, the hero plays its entrance: title words rise (already exists, it must wait for the intro now), and the 3D mark arrives (add `setEntrance(value)` or similar to `HexSceneHandle`: scale up from about 0.5 with a settling spin over about 1.2 s).
   - A visible "Saltar intro" button (bottom center, small ghost style) and Escape or a click on the layer skip to the end quickly (the iris finishes in about 0.4 s).
   - The layer must not trap focus or stay in the DOM afterwards.
2. Recargas: `OperatorDial`.
   - Operators from `listOperators()` (`src/api/topups.ts`); show a quiet skeleton while loading.
   - Stage: a line-art phone (rounded rectangle outline, notch, side button) whose screen tints to the active operator's `color` at low opacity, shows the operator name large, and four signal bars.
   - Beside it (below on phones) a vertical list of operators as a `role="radiogroup"` with `role="radio"` items: the active one is bright mint with a hexagon marker, the rest dim.
   - Scroll drives the choice: the section pins for about 50vh per operator and the scroll position selects the operator (snapped). Clicking an item selects it and scrolls the page to that operator's position (Lenis or `ScrollTrigger` scroll), so scroll and click never fight.
   - Primary CTA "Recargar con {nombre}": a short charge animation (signal bars fill, a mint pulse on the screen, about 0.7 s), then `navigate("/recargas?operador=<id>")`.
   - Reduced motion: no pin; the radiogroup and the phone still change on click; the CTA navigates immediately.
3. Impresiones: `PrinterScene`.
   - Line-art printer: body, paper input tray at the top back, output slot at the front, a small status LED.
   - A blank sheet (navy fill, mint outline) above the printer.
   - Scroll (scrub): the sheet slides down into the input tray (clipped by the printer top, it disappears inside), the LED blinks, then a printed sheet comes out of the output slot while its text lines draw in.
   - CTA "Subir un archivo": plays a quick feed (about 0.9 s), then `navigate("/impresiones")`.
   - Secondary CTA, only when `useStoreContact().whatsapp` is set: "Enviar por WhatsApp", a link built with `whatsappLink(number, "Hola, quiero imprimir un archivo.")`, new tab, `rel="noopener noreferrer"`, `MessageCircle` icon.
   - Reduced motion: the printed sheet already out, CTA navigates immediately.
4. Papelería: `StationeryScene`.
   - A line-art tote bag; on scroll (scrub) a pencil, a notebook and a ruler drop into it one by one with a small settle; a hexagon badge on the bag counts 0 to 3.
   - CTA "Ver la papelería": the bag lifts and leaves toward the top right (about 0.6 s), then `navigate("/tienda")`.
5. Fly to cart in `ProductFan`: on "Agregar", a small swatch clone flies on a curved path to the visible element with `data-cart-target` (header cart link on desktop, tab bar cart on phones; pick the one with a non-zero bounding box), leaving a short mint trail; the target does a small bump. Implement as `src/experience/flyToCart.ts` (pure DOM + GSAP, cleans up after itself). Reduced motion: no flight. The cart logic and the aria-live message stay as they are.
6. Clean-up of the current code: `Preloader.tsx` removed with its CSS; no dead CSS for removed images.
7. E2E (`tests/e2e/test_experience.py`; keep the three existing tests passing, they use the `page` fixture which skips the intro):
   - Intro: a fresh context without `skip_first_visit` at normal motion shows `.intro`, "Saltar intro" removes it, and it does not come back after a reload in the same context.
   - OperatorDial: choosing an operator by click and pressing "Recargar con ..." lands on `/recargas?operador=<id>`.
   - PrinterScene: "Subir un archivo" lands on `/impresiones`.
   - StationeryScene: "Ver la papelería" lands on `/tienda`.
   - Fly to cart: after "Agregar" the cart count is 1 and no clone is left in the DOM.
   - Reduced motion: every service CTA still works and nothing is hidden.
   - No horizontal scroll at 390 px.
8. Gates: same as Executor A (frontend lint, typecheck, unit tests, build; full E2E on the rebuilt frontend). Check the result visually: capture screenshots at 1440x900 and 390x844 with WebGL (`chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])`) through the intro, each service scene at the start, middle and end of its scroll, and fix anything that looks off (misaligned lines, clipped text, overlaps with the header or the phone tab bar, jank). Save them under `/tmp/claude-1000/-home-lnxmacreat/617b2c89-f0ed-4d2e-9466-7ab0b86d84e7/scratchpad/xp2/` and list the paths in your report.

## Both executors

- Do not commit; the coordinator reviews and commits.
- Do not touch `.env*` files or `CHANGELOG.md`.
- Report: files changed, gate results with numbers, anything you could not do and why.
