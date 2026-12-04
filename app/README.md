# app

Everything that runs.

| Folder | Runs where | Purpose |
|---|---|---|
| `microservices/commerce/` | Cloud | The API: orders, top-ups, printing, catalog, payments, agent channel, admin |
| `frontend/` | Cloud | Customer storefront, staff console, practice Bemovil page, and the nginx edge in front of `commerce` |
| `agent/` | Shop PC | Receives orders over an outbound WebSocket and prepares them for the operator |

The browser only talks to nginx, nginx only forwards to `commerce`, and the agent only dials out.
That single direction of connection is what lets the shop PC stay closed to the internet.
