# Design: Elite Design Integration

## Technical Approach

Keep the frontend's plain-CSS architecture (ADR-10 of `elite-commerce-mvp`) and swap its content for Elite Intel's system.
`src/styles/tokens.css` becomes a one-to-one port of Elite Intel's `tailwind.config.cjs` plus the Tailwind defaults it relies on (slate, rose, cyan, amber).
`src/styles/global.css` is rewritten around Elite Intel's component classes.
Pages keep their routes, API calls, labels and test ids, so the E2E suite doubles as the regression net.

## Tokens

| Token | Value | Elite Intel source | Use |
|---|---|---|---|
| `--navy-900` | `#0a0e1a` | `navy.900` | page ground |
| `--navy-800` | `#0f1629` | `navy.800` | top bar, inputs, bottom tabs |
| `--navy-700` | `#151d35` | `navy.700` | cards (at 60 % with blur) |
| `--navy-600` | `#1c2541` | `navy.600` | secondary buttons, table header |
| `--navy-500` | `#243050` | `navy.500` | hover |
| `--mint-400` | `#5eead4` | `mint.400` | focus ring highlight |
| `--mint-500` | `#2dd4bf` | `mint.500` | accent text, active nav |
| `--mint-600` | `#00d4aa` | `mint.600` | primary buttons, success |
| `--mint-700` | `#00b894` | `mint.700` | primary pressed |
| `--cyan-400` | `#22d3ee` | `cyan.400` | in-progress state |
| `--amber-400` | `#fbbf24` | Tailwind amber | waiting state (new, needed for queues) |
| `--rose-400` | `#fb7185` | Tailwind rose | failure text |
| `--rose-600` | `#e11d48` | Tailwind rose | destructive fill |
| `--slate-100/300/400/500` | `#f1f5f9` `#cbd5e1` `#94a3b8` `#64748b` | Tailwind slate | text ramp |
| `--hairline` | `rgba(255,255,255,.06)` | `border-white/[0.06]` | card and bar borders |
| `--line` | `rgba(255,255,255,.10)` | `border-white/10` | field borders |
| `--shadow-card`, `--shadow-glow` | as Elite Intel | `boxShadow` | depth |

Type: Inter 400/500/600/700/800, loaded from Google Fonts.
Scale: 12, 14, 16 body, 18, 20, 24 page title, 30, 36 hero, 48 brand wordmark (desktop hero only).
Wordmark: 800 weight, `letter-spacing: .12em`, uppercase, INTEL in `--mint-500`.

## Status Language

| Status | Label | Chip |
|---|---|---|
| `AWAITING_PAYMENT` | Esperando pago | slate outline |
| `PENDING_OPERATOR` | Esperando operador | amber text on amber 10 % |
| `IN_PROGRESS` | En preparación | cyan text on cyan 10 % |
| `COMPLETED`, `READY_FOR_PICKUP`, `DELIVERED` | Completada, Lista para recoger, Entregada | mint text on mint 10 % |
| `FAILED`, `CANCELLED` | Fallida, Cancelada | rose text on rose 10 % |
| `REFUNDED` | Reembolsada | slate text on slate 10 % |

Mint keeps one meaning in both apps: money in, work done.

## Components

| Component | Elite Intel origin | Notes |
|---|---|---|
| `BrandMark` | `EliteLogo` SVG | same paths and colors, `aria-hidden` |
| `Wordmark` | TopBar span | adds a product label: "Tienda" or "Mostrador" |
| `.card` | `.card` | `rounded-xl`, hairline, `navy-700/60`, blur |
| `.btn-primary` / `.btn-secondary` / `.btn-danger` / `.btn-ghost` | same | primary uses navy text on mint (AA) |
| `.field`, `.label`, `.helper-error` | same | 44 px min height |
| `PageHeader` | page title + subtitle + actions | used on every staff page and customer flows |
| `KpiCard` | `KpiCard` | tone washes: neutral cyan, positive mint, negative rose, waiting amber |
| `Segmented` | Income/Expense pill toggle | payment method, ink, plan kind |
| `EmptyState` | "No transactions found" card | title + hint + optional action |
| `AmountPrivacy` | eye toggle | context + `Money` renders `••••••` |
| `StatusChip` | new, same pill shape as nav | table above |
| Icons | `lucide-react` | Smartphone, Printer, ShoppingBag, ShoppingCart, Home, PackageSearch, ListOrdered, Tags, Percent, Cpu, BarChart3, Eye, EyeOff, LogOut, Search |

## Layouts

### Storefront, phone

```
┌──────────────────────────────┐
│ ⬡ ELITE INTEL  Tienda    ?   │  navy-800 bar, hairline bottom
├──────────────────────────────┤
│ Page title                   │
│ muted subtitle               │
│ ┌──────────card───────────┐  │
│ │ flow content            │  │
│ └─────────────────────────┘  │
│                              │
├──────────────────────────────┤
│ ⌂      📱     🖨     🛍    🛒2 │  bottom tabs, mint = current
│Inicio Recargas Impr. Tienda Carrito
└──────────────────────────────┘
```

### Storefront, desktop

```
┌────────────────────────────────────────────────────────────┐
│ ⬡ ELITE INTEL Tienda   [Recargas][Impresiones][Tienda]   ? Mi cuenta  Carrito(2) │
└────────────────────────────────────────────────────────────┘
          content column, max 1120 px, cards on navy-900
```

### Storefront home

```
        ⬡  ELITE INTEL            (centered, Elite TopBar echo)
   Pide desde tu celular. Lo dejamos listo en el mostrador.
        ( ⊕  Hacer una recarga )  mint bubble, glow
┌ Recargas ┐ ┌ Impresiones ┐ ┌ Papelería ┐   service cards with icons
┌──────── Sigue tu pedido: [ K7M4QX ] [Ver] ────────┐
   Cómo funciona: 3 numbered steps (a real sequence)
```

### Staff console (mirrors Elite Intel TopBar)

```
┌──────────────────────────────────────────────────────────┐
│                ⬡  ELITE INTEL  Mostrador                 │
├──────────────────────────────────────────────────────────┤
│ [Cola][Catálogo][Planes][Tarifas][Agente][Reportes]  👁  ⎋ │
└──────────────────────────────────────────────────────────┘
 Cola en vivo                                   ● Agente en línea
 Pedidos que llegan en tiempo real.             ● Conectado
┌Esperando operador┐┌En preparación┐┌Listos┐┌Ventas de hoy┐
┌ Filters card: Servicio  Estado ─────────────────────────┐
┌ Table card: Código Servicio Estado Monto Edad  Ver ─────┐
                                   ┌ Detail panel (right) ┐
```

On phones the console table collapses to stacked cards and the detail panel becomes a full-height sheet.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| Framework | Keep plain CSS, port tokens and class names | Same vocabulary without rewriting every page into utilities |
| Theme | Dark only, like Elite Intel | One product family; AA verified for daylight legibility |
| Staff navigation | Elite TopBar pattern instead of the sidebar | Zero relearning for an operator who uses Elite Intel all day |
| Customer navigation | Bottom tabs on phones | Thumb reach; Elite Intel never targeted phones |
| Amount privacy | Port the eye toggle to staff pages only | The shop screen faces customers; customers see only their own totals |
| Signature motion | Replace the CMYK misregistration with a mint check pulse on confirmation | The CMYK metaphor belonged to the proposal identity |
| Elite Intel defects | Do not port `zoom: 1.5`, white-on-mint bubble text, unloaded Inter | Accessibility floor |

## Testing

- Existing unit tests and all E2E journeys unchanged in intent; selectors follow labels and roles, not classes.
- New unit tests: amount privacy context, KPI counting, tracking-code form validation.
- New E2E: home tracking box, bottom tabs at 390 px, privacy toggle persists, brand shell present, Bimóvil page unbranded, no horizontal scroll at 360 px.
- `scripts/check-contrast.mjs`: computes WCAG ratios for every declared pair in `tokens.css`; runs in `npm test`.
