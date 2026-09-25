# topups Specification

## Purpose

Define how customers choose an operator, a validated Colombian mobile and a plan, and how a payable top-up reaches the shop agent while only an operator can close it.

> **Archive provenance (2026-09-25)**: created from change `elite-commerce-mvp` (archived at `openspec/changes/archive/2026-09-25-elite-commerce-mvp/`).
> Every requirement below was verified by automated tests on revision `78f79e1`; see that change's `verify-report.md`.

## Requirements

### Requirement: Operators and plans SHALL come from an admin-managed catalog (RF-REC-01, RF-REC-03)

`GET /api/v1/topups/operators` MUST list active operators (seed: Claro, Movistar, Tigo, WOM).
`GET /api/v1/topups/operators/{id}/plans` MUST list active plans with `id`, `name`, `kind` (`recarga` | `paquete`), `amount_cop`, `validity_days`, `data_gb`, `reference`.
Plans flagged `reference: true` MUST be labelled as reference values in every UI.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Plans per operator
- GIVEN operator `claro` has 5 active plans and 1 inactive plan
- WHEN a client lists Claro plans
- THEN exactly 5 plans are returned

### Requirement: Phone numbers SHALL be validated as Colombian mobiles (RF-REC-02)

A phone MUST be exactly 10 digits and start with `3`, after stripping spaces, dashes and an optional `+57` prefix.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Normalized number accepted
- GIVEN the input `+57 300 123 4567`
- WHEN a top-up is created
- THEN the stored phone is `3001234567`

#### Scenario: Invalid number rejected
- GIVEN the input `2001234567`
- WHEN a top-up is created
- THEN the API responds 422 with field `phone`

### Requirement: A top-up order SHALL be dispatched to the agent once payable (RF-REC-04, RF-REC-05)

`POST /api/v1/topups` MUST create an order in `AWAITING_PAYMENT` with the plan amount.
With `payment_method: "store"` the order MUST move immediately to `PENDING_OPERATOR`.
With `payment_method: "online"` it MUST move to `PENDING_OPERATOR` on `payment.approved`.
Entering `PENDING_OPERATOR` MUST dispatch the order to the connected agent.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Pay in store
- GIVEN a valid Claro plan
- WHEN the customer creates a top-up with `payment_method: "store"`
- THEN the order is `PENDING_OPERATOR` and an `order.dispatch` is sent to the agent

### Requirement: The operator SHALL close every top-up (RF-REC-07)

A top-up MUST only reach `COMPLETED` or `FAILED` through an operator action (panel or agent), never automatically.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Agent cannot self-complete
- GIVEN a top-up in `IN_PROGRESS`
- WHEN the agent sends `order.result` without `operator_confirmed: true`
- THEN the order stays `IN_PROGRESS`
