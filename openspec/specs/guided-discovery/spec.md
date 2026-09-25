# guided-discovery Specification

## Purpose

Define the immersive, interactive proposal experience and the storefront first-visit discovery tour.

> **Archive provenance (2026-09-25)**: created from change `elite-commerce-mvp` (archived at `openspec/changes/archive/2026-09-25-elite-commerce-mvp/`).
> Every requirement below was verified by automated tests on revision `78f79e1`; see that change's `verify-report.md`.

## Requirements

### Requirement: The proposal demo SHALL be an interactive journey, not a scrolling page

`docs/demo.html` MUST open on a single entry scene with one primary action that starts the journey.
The journey MUST present one scene at a time, where the visitor plays the customer (places a top-up), watches the cloud (state machine and dispatch), plays the operator (validates on the shop PC) and receives the result.
After the first journey the visitor MUST unlock a platform map from which every remaining point (printing, catalog, admin, architecture, security, phases, investment, open questions) is entered on demand.
Progress MUST be visible, keyboard operable (arrows, Enter, Escape) and MUST respect `prefers-reduced-motion`.
The file MUST be self-contained and work offline except for web fonts.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: First visit
- GIVEN a visitor opens `demo.html`
- WHEN the page loads
- THEN only the entry scene and its primary button are shown

#### Scenario: Unlocking the map
- GIVEN the visitor completed the top-up journey
- WHEN the result scene ends
- THEN the platform map is available with every remaining point enterable in any order

### Requirement: The storefront SHALL offer a first-visit discovery tour

The storefront MUST show, on first visit, a "Descubre cómo funciona" entry that walks through the three services in place, with skip and resume, remembered per browser.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Skip remembered
- GIVEN a visitor skipped the tour
- WHEN they return
- THEN the tour does not open automatically but stays available from the header
