# visual-identity Specification

## Purpose

Define the Elite Intel design system inside the commerce frontend, the accessibility floor it must meet, and the shared shell and interactions that make the storefront and the staff console one product family with Elite Intel.

> **Archive provenance (2026-09-29)**: created from change `elite-design-integration` (archived at `openspec/changes/archive/2026-09-29-elite-design-integration/`).

## Requirements

### Requirement: The commerce UI SHALL use the Elite Intel design system

The frontend MUST use the Elite Intel palette (navy 900-500, mint 400-700, rose for negative outcomes), the Inter typeface loaded explicitly, `rounded-xl` cards with hairline borders, `rounded-lg` controls, Lucide icons, and the three-hexagon brand mark with the "ELITE INTEL" wordmark.
Component classes MUST keep Elite Intel's names (`card`, `btn-primary`, `btn-secondary`, `btn-danger`, `field`, `label`) so both codebases read the same.
The practice Bimóvil page MUST NOT carry Elite branding, because it stands in for a third-party portal.

**Status**: ARCHIVED (verified 2026-09-29, change `elite-design-integration`).

#### Scenario: Shared brand shell
- GIVEN a visitor opens any storefront or staff page
- WHEN the page renders
- THEN the header shows the three-hexagon mark and the "ELITE INTEL" wordmark with its product label

#### Scenario: Third-party stand-in stays neutral
- GIVEN the agent opens `/sandbox/bimovil`
- WHEN the page renders
- THEN no Elite mark or wordmark is shown

### Requirement: The design system SHALL meet an accessibility floor

Every text and status color pair MUST reach WCAG 2.1 AA contrast (4.5:1 for body text, 3:1 for large text and UI boundaries).
Primary buttons MUST use navy text on mint.
Interactive targets MUST be at least 44 px, focus MUST be visible, and non-essential motion MUST stop under `prefers-reduced-motion`.
The layout MUST NOT depend on CSS `zoom` and MUST NOT scroll horizontally at 360 px.

**Status**: ARCHIVED (verified 2026-09-29, change `elite-design-integration`).

#### Scenario: Contrast verified
- GIVEN the token file
- WHEN the contrast check runs
- THEN every declared text/background pair reports at least its required ratio

#### Scenario: Narrow phone
- GIVEN a 360 px wide viewport
- WHEN any customer page loads
- THEN the document is not wider than the viewport

### Requirement: The staff console SHALL mirror Elite Intel's shell

The console MUST use Elite Intel's navigation pattern (centered brand, pill navigation with icons, mint active pill), page headers (title, muted subtitle, actions on the right), KPI cards, filter card, table card and empty states.
The live queue MUST show KPI cards for orders waiting for the operator, in preparation, ready for pickup, and today's closed sales.

**Status**: ARCHIVED (verified 2026-09-29, change `elite-design-integration`).

#### Scenario: Queue KPIs
- GIVEN two orders waiting for the operator and one in preparation
- WHEN staff open the live queue
- THEN the "Esperando operador" card shows 2 and "En preparación" shows 1

### Requirement: Staff SHALL be able to hide amounts on screen

Like Elite Intel, the console MUST offer an eye toggle that replaces every money amount with `••••••`.
The choice MUST persist per browser and MUST NOT affect data sent to the API.

**Status**: ARCHIVED (verified 2026-09-29, change `elite-design-integration`).

#### Scenario: Amounts hidden
- GIVEN staff turned amounts off
- WHEN the queue re-renders or the page reloads
- THEN every amount shows `••••••`

### Requirement: Customers SHALL reach services and tracking with one thumb

On phones the storefront MUST show a bottom tab bar with Inicio, Recargas, Impresiones, Tienda and Carrito (with item count), and the home page MUST let a customer type a tracking code to open their order.

**Status**: ARCHIVED (verified 2026-09-29, change `elite-design-integration`).

#### Scenario: Track from home
- GIVEN a customer with tracking code `K7M4QX`
- WHEN they type it on the home page and submit
- THEN the tracking page for `K7M4QX` opens

#### Scenario: Bottom navigation
- GIVEN a 390 px viewport
- WHEN any customer page renders
- THEN the bottom tab bar is visible and the current section is marked

