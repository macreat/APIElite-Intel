# order-lifecycle Specification

## Purpose

Define the single order entity shared by top-ups, printing and catalog: its state machine, idempotent creation, immutable audit trail, public tracking and payment expiry.

> **Archive provenance (2026-09-25)**: created from change `elite-commerce-mvp` (archived at `openspec/changes/archive/2026-09-25-elite-commerce-mvp/`).
> Every requirement below was verified by automated tests on revision `78f79e1`; see that change's `verify-report.md`.

## Requirements

### Requirement: Orders SHALL follow a single state machine

Every order (top-up, print, catalog) MUST move only through these transitions (SPEC §6.4):
`CREATED -> AWAITING_PAYMENT`, `AWAITING_PAYMENT -> PENDING_OPERATOR`, `AWAITING_PAYMENT -> CANCELLED`, `PENDING_OPERATOR -> IN_PROGRESS`, `IN_PROGRESS -> COMPLETED`, `IN_PROGRESS -> READY_FOR_PICKUP`, `IN_PROGRESS -> FAILED`, `READY_FOR_PICKUP -> DELIVERED`, `FAILED -> REFUNDED`.
Any other transition MUST be rejected with HTTP 409 and error code `invalid_transition`.
`COMPLETED` MUST only be reachable by top-up orders, and `READY_FOR_PICKUP` MUST only be reachable by print and catalog orders.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Valid transition
- GIVEN a top-up order in `IN_PROGRESS`
- WHEN the operator sets status `COMPLETED`
- THEN the order status is `COMPLETED`

#### Scenario: Illegal jump rejected
- GIVEN an order in `AWAITING_PAYMENT`
- WHEN any actor sets status `COMPLETED`
- THEN the API responds 409 `invalid_transition` and the status is unchanged

#### Scenario: Wrong terminal for service
- GIVEN a print order in `IN_PROGRESS`
- WHEN the operator sets `COMPLETED`
- THEN the API responds 409 `invalid_transition`

### Requirement: Order creation SHALL be idempotent (RNF-07)

Every order-creating request MUST carry an `Idempotency-Key` header.
A repeated request with the same key MUST return the original order with HTTP 200 instead of creating a new one.
A request without the header MUST be rejected with 400 `idempotency_key_required`.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Retry returns the same order
- GIVEN a top-up created with key `k1`
- WHEN the same request is sent again with key `k1`
- THEN the response contains the same `order_id` and no second order exists

### Requirement: State changes SHALL be audited immutably (RNF-08)

Every status change MUST append an `order_event` with `from_status`, `to_status`, `actor_type` (`customer` | `operator` | `admin` | `agent` | `system` | `payment`), `actor_id`, `source` and timestamp.
Order events MUST NOT be updatable or deletable through any API.
Failed transitions MUST record a mandatory `reason`.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Failure requires reason
- GIVEN an order in `IN_PROGRESS`
- WHEN the operator sets `FAILED` without a reason
- THEN the API responds 422 and the status is unchanged

### Requirement: Orders SHALL expose a public tracking view

Each order MUST have a short public `tracking_code` (6 uppercase alphanumerics, no ambiguous characters 0/O/1/I).
`GET /api/v1/orders/track/{tracking_code}` MUST return status, service, amount, timeline and pickup code without personal data beyond the last 4 digits of the phone.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Customer tracks an order
- GIVEN an order with tracking code `K7M4QX`
- WHEN anyone requests `/api/v1/orders/track/K7M4QX`
- THEN the response lists the status timeline and masks the phone as `******4567`

### Requirement: Unpaid online orders SHALL expire

Orders in `AWAITING_PAYMENT` with online payment MUST move to `CANCELLED` after 30 minutes (configurable) with actor `system`.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Expiry
- GIVEN an online-payment order created 31 minutes ago and still `AWAITING_PAYMENT`
- WHEN the expiry sweep runs
- THEN the order is `CANCELLED` with an audit event from `system`
