# Delta for admin-console

## ADDED Requirements

### Requirement: Access SHALL be role-based (RF-ADM-01, RF-ADM-07, RNF-03)

Roles are `customer`, `operator` and `admin`.
Customers MAY sign in with phone plus a 6-digit OTP (in the MVP the OTP is shown in the API log and the response when `OTP_DEV_ECHO=true`) and MAY check out as guests.
Staff sign in with email and password (bcrypt) and receive a JWT valid 15 minutes plus a refresh token.
Operators MUST access the queue and status changes; only admins MUST access CRUD, device tokens and reports.

#### Scenario: Operator blocked from CRUD
- GIVEN an operator JWT
- WHEN it calls `POST /api/v1/admin/products`
- THEN the API responds 403

### Requirement: The queue SHALL update in real time (RF-ADM-02, RF-ADM-04)

The admin console MUST subscribe to `/admin/ws` (JWT in the first message) and receive `order.created` and `order.status_changed` events without polling.
It MUST filter by service and status, show age since creation, highlight orders older than 10 minutes in `PENDING_OPERATOR`, and show agent online state and last heartbeat.
Operators MUST be able to move an order to its next valid states, entering a reason for `FAILED`.

#### Scenario: New order appears
- GIVEN the admin console is open
- WHEN a customer places a top-up
- THEN the order appears in the queue in under 3 s without reloading

### Requirement: Admins SHALL manage catalog data (RF-ADM-03)

Admins MUST create, update and deactivate products, plans and print rates.
Deactivation MUST hide items from customers without deleting history.

#### Scenario: Deactivated plan hidden
- GIVEN an admin deactivates a plan
- WHEN a customer lists that operator's plans
- THEN the plan is not listed and past orders still reference it

### Requirement: Daily report SHALL summarize operations (RF-ADM-05, RF-ADM-06)

`GET /api/v1/admin/reports/daily?date=YYYY-MM-DD` MUST return sales per service, count of failed orders with reasons and median minutes from `PENDING_OPERATOR` to closure.
`GET /api/v1/orders/me` MUST return the signed-in customer's history.

#### Scenario: Report totals
- GIVEN two completed top-ups of 10000 and 5000 COP today
- WHEN the admin requests today's report
- THEN `topup` sales equal 15000

### Requirement: Completed sales MAY sync to Elite Intel (SPEC §11)

When `ELITE_CONNECTOR_URL` is set, each order reaching `COMPLETED` or `DELIVERED` MUST be posted to Elite Intel `POST /api/v1/transactions` as `INCOME` with the mapped category, amount, quantity and `notes` containing the order id, retrying with backoff and never blocking the order flow.

#### Scenario: Connector disabled
- GIVEN `ELITE_CONNECTOR_URL` is empty
- WHEN an order completes
- THEN no outbound call is made
