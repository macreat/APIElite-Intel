# payments Specification

## Purpose

Define the replaceable online payment checkout, signed and deduplicated webhooks, and pay-in-store.

> **Archive provenance (2026-09-25)**: created from change `elite-commerce-mvp` (archived at `openspec/changes/archive/2026-09-25-elite-commerce-mvp/`).
> Every requirement below was verified by automated tests on revision `78f79e1`; see that change's `verify-report.md`.

## Requirements

### Requirement: Online payment SHALL go through a replaceable checkout (RF-REC-04, RF-CAT-03)

Online orders MUST receive a `checkout_url` from the payment module.
In the MVP the provider is `sandbox`: a hosted page that lets the customer approve or decline.
The provider MUST be selected by configuration so Wompi or Mercado Pago can replace it without touching order code.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Sandbox approval
- GIVEN an online top-up in `AWAITING_PAYMENT`
- WHEN the customer approves in the sandbox checkout
- THEN a `payment.approved` event moves the order to `PENDING_OPERATOR`

### Requirement: Payment webhooks SHALL be signature-verified (SPEC §12)

`POST /api/v1/payments/webhook` MUST verify an HMAC-SHA256 signature header against the configured secret and reject invalid signatures with 401.
Processing the same webhook event id twice MUST be a no-op.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Forged webhook
- GIVEN a webhook with a wrong signature
- WHEN it is received
- THEN the API responds 401 and no order changes

### Requirement: Pay in store SHALL skip online checkout

Orders with `payment_method: "store"` MUST go straight to `PENDING_OPERATOR` and show "Paga en la tienda" in tracking.

**Status**: ARCHIVED (verified 2026-09-25, change `elite-commerce-mvp`).

#### Scenario: Store payment
- GIVEN a catalog checkout with `payment_method: "store"`
- WHEN it is created
- THEN no `checkout_url` is returned and the order is `PENDING_OPERATOR`
