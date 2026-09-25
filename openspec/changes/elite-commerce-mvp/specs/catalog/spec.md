# Delta for catalog

## ADDED Requirements

### Requirement: Products SHALL be browsable (RF-CAT-01, RF-CAT-02)

`GET /api/v1/products` MUST support `q` (accent and case insensitive), `category`, `in_stock`, `page`, `page_size` (max 60) and return `{items, total, page, page_size}`.
`GET /api/v1/products/{id}` MUST return name, category, price, stock and description.
The seed MUST load the 139 real products from `data/seed_catalog.json` only when the table is empty.

#### Scenario: Accent-insensitive search
- GIVEN a product named `Bolígrafo Kilométrico`
- WHEN a client searches `boligrafo`
- THEN the product is in the results

### Requirement: Checkout SHALL reserve stock (RF-CAT-03, RF-CAT-04, RF-CAT-05)

`POST /api/v1/cart/checkout` MUST validate that every tracked-stock item has enough units, create one catalog order with its items and a pickup code, and decrement stock atomically when the order is confirmed (reaches `PENDING_OPERATOR`).
Products with `stock: null` are untracked and never block checkout.
When stock falls at or below the product threshold (default 2) a `stock.low` event MUST be emitted and shown in the admin console.

#### Scenario: Insufficient stock
- GIVEN a product with stock 1
- WHEN a checkout requests 3 units
- THEN the API responds 409 `insufficient_stock` naming the product

#### Scenario: Low stock alert
- GIVEN a product with stock 3 and threshold 2
- WHEN a confirmed order takes 1 unit
- THEN a `stock.low` alert exists for that product
