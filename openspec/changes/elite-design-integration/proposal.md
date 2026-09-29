# Proposal: Elite Design Integration

## Intent

Make the commerce storefront and staff console look and behave like Elite Intel, so the owner, the operator and the customer meet one product family.
Use the redesign to fix the UX gaps that show up once both apps sit on the same shop PC.

## Scope

### In Scope
- Replace the commerce visual system with Elite Intel's tokens, type, shapes, icons and brand mark.
- Staff console: Elite Intel navigation shell, KPI row, filter card, table card, order detail panel, amount privacy toggle.
- Storefront: Elite brand shell, bottom tab bar on phones, order-tracking box on the home page, restyled flows (top-up, print, catalog, cart, payment, tracking, account).
- Practice Bimóvil page stays neutral (it imitates a third-party portal, not Elite).
- Accessibility floor: WCAG AA contrast for every text/state token, visible focus, 44 px targets, reduced motion.

### Out of Scope
- Changing any API contract or business behaviour.
- Re-theming `docs/demo.html` and the PRD (follow-up change after approval).
- A shared design-token package between repositories (future work).

## Capabilities

### New Capabilities
- `visual-identity`: the shared Elite design system and its accessibility floor inside the commerce frontend.

### Modified Capabilities
- `admin-console`: amount privacy toggle and KPI row (additive; existing requirements unchanged).
- `guided-discovery`: storefront tour keeps its behaviour; only its visuals change (no requirement change).

## Approach

Port Elite Intel's Tailwind tokens to CSS custom properties with the same names (`--navy-900`, `--mint-600`...), and its component classes with the same names (`.card`, `.btn-primary`, `.btn-secondary`, `.field`, `.label`).
Add `lucide-react` for icons, load Inter explicitly.
Rebuild layouts screen by screen, keeping every route, API call and test id.

## Rollback Plan

The change touches only `app/frontend`.
Reverting the change's commits restores the previous identity; no data or API migration is involved.

## Success Criteria

- [ ] An operator who knows Elite Intel recognises the console's navigation, cards, buttons and tables without explanation.
- [ ] Every E2E journey still passes on phone and desktop.
- [ ] Contrast script reports AA for every text and state token pair.
- [ ] No horizontal scroll at 360 px; no console errors.
