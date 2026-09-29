# Exploration: Elite Design Integration

## Question

The commerce platform shipped with its own "process printing" identity (paper, CMYK inks, registration marks).
The store already runs Elite Intel, a desktop BI app with an established look.
The owner and the operator will use both products on the same PC, often side by side.
How do we make the commerce UI feel like the same product family, and what UX changes come with it?

## Elite Intel Design System (as built, `repository/elite-intel/frontend`)

| Aspect | Elite Intel |
|---|---|
| Theme | Dark only |
| Grounds | navy-900 `#0a0e1a` page, navy-800 `#0f1629` bars and inputs, navy-700 `#151d35` cards at 60 % with blur, navy-600 `#1c2541` secondary buttons, navy-500 `#243050` hover |
| Accent | mint-600 `#00d4aa` primary, mint-500 `#2dd4bf` text accents, mint-400 `#5eead4`, mint-700 `#00b894` |
| Semantic | income = mint, expense = rose-400/600, neutral = white with cyan-500 wash |
| Text | slate-100 body, slate-400 labels and subtitles, slate-500 placeholders |
| Type | Inter stack; titles bold white; labels `text-sm font-medium slate-400` |
| Shape | `rounded-xl` cards with `border-white/6%`, `rounded-lg` buttons and fields |
| Depth | `shadow-card` hairline, `shadow-glow` mint on primary hover |
| Brand | Three-hexagon mark (mint top hexagon, navy lower ones, mint node) and wide extrabold "ELITE INTEL" with INTEL in mint |
| Navigation | Centered brand, floating mint "bubble" primary action, pill nav with Lucide icons, active pill `mint/10` + mint text |
| Patterns | Page header (title + muted subtitle + secondary actions right), filter card, table in card with small caps headers, centered empty state, pill segmented toggle, 2-column form card with Cancel/Save, Previous/"Page x of y"/Next, eye toggle hiding amounts |

Issues found in Elite Intel that must not be copied:

- `body { zoom: 1.5 }` breaks responsive layout and browser zoom.
- White text on the mint bubble gradient is about 1.9:1 contrast; its own `.btn-primary` uses navy text, which passes.
- Inter is named but never loaded, so users without Inter installed get Segoe UI or Roboto.

## Current Commerce UI

- Plain CSS tokens (`tokens.css`, `global.css`, about 1,200 lines), 329 class usages, no UI kit, no icons.
- Light paper theme, Archivo wide display type, CMYK accents, crop marks.
- Customer, staff and practice pages share one stylesheet.

## Options

| Option | Pros | Cons |
|---|---|---|
| A. Adopt Tailwind and copy Elite Intel classes | Same utility vocabulary as the sibling repo | Rewrites every page; two build systems to keep in sync anyway, since the repos do not share code |
| B. Port Elite tokens and component classes into the existing CSS architecture | Same values, same component names (`card`, `btn-primary`, `field`, `label`), no framework churn; one token file is the contract | Values are duplicated across repos until a shared package exists |
| C. Keep the commerce identity | No work | Two products for one shop, two mental models for one operator |

## Recommendation

Option **B**, plus the UX changes that the shared shell makes possible:

1. One brand shell: the Elite Intel mark and wordmark, with a product label ("Tienda" for customers, "Mostrador" for staff).
2. The staff console copies Elite Intel's navigation (centered brand, pill nav with icons, KPI cards, filter card, table card), so the operator switches apps without relearning.
3. The eye toggle hides money on the staff console too: the shop screen faces customers.
4. The customer storefront keeps the same tokens but is built for thumbs: a bottom tab bar on phones, and a "Sigue tu pedido" box on the home page, because customers come back to track without a link.
5. Fix the three Elite Intel issues above in the commerce implementation, and report them back for Elite Intel.

## Risks

| Risk | Mitigation |
|---|---|
| Dark UI legibility on phones in daylight | AA contrast on every text and state token, verified by script; large type for codes and totals |
| Status colors collide with income/expense semantics | Statuses use amber (waiting), cyan (in progress), mint (done), rose (failed); mint keeps meaning "good" in both apps |
| Proposal demo keeps the CMYK identity | Follow-up change re-themes `docs/demo.html` once the product look is approved |
