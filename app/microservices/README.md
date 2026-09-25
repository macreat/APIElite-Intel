# microservices

Domain services.
The MVP ships one, `commerce`, with one module per service named in SPEC v0.1 §6.3 (auth, orders, topups, printing, catalog, payments, notifications, agent, admin, connector).

Each module owns its tables and publishes the SPEC event names (`order.created`, `order.status_changed`, `payment.approved`, `stock.low`) on an in-process bus.
Extracting a module into its own service later means moving its folder and swapping the bus for Redis Streams; the HTTP and event contracts stay the same.
