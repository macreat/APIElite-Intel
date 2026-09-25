# Delta for agent-channel

## ADDED Requirements

### Requirement: The agent SHALL connect outbound only (RNF-03, RNF-04)

The agent MUST open a WebSocket to `/agent/ws` and MUST NOT listen on any port.
It MUST authenticate with a device token issued by an admin (`POST /api/v1/admin/agent-devices`), sent in the first `hello` message; unknown or revoked tokens MUST be closed with code 4401.
Device tokens MUST be stored hashed on the server.

#### Scenario: Revoked device
- GIVEN a revoked device token
- WHEN the agent sends `hello`
- THEN the server closes the socket with 4401

### Requirement: Orders SHALL be delivered exactly once in effect (RNF-01, RNF-02, RNF-07)

On entering `PENDING_OPERATOR` the server MUST push `order.dispatch` with `order_id`, `service`, `payload`, `idempotency_key`, `issued_at` to the connected agent within 3 s.
The agent MUST reply `order.ack`; the order then moves to `IN_PROGRESS` with actor `agent`.
If no agent is connected the order MUST stay `PENDING_OPERATOR` and be replayed, oldest first, when an agent says `hello`.
Unacknowledged dispatches MUST be resent every 30 s.
The agent MUST keep processed idempotency keys locally and ignore duplicates.

#### Scenario: Offline then reconnect
- GIVEN the agent is offline and two orders are placed
- WHEN the agent connects
- THEN both orders are dispatched in creation order and each is acknowledged once

### Requirement: Heartbeat SHALL report liveness (RF-ADM-04, RNF-11)

The agent MUST send `heartbeat` every 15 s.
The server MUST record `last_seen_at` and report the agent `offline` when no heartbeat arrived for 45 s.

#### Scenario: Offline detection
- GIVEN the last heartbeat was 50 s ago
- WHEN the admin console reads agent status
- THEN the agent is `offline`

### Requirement: The agent SHALL prepare, never execute, provider actions (SPEC §10, RNF-06)

For top-ups the agent MUST open the configured Bimovil URL with a persistent local browser profile and pre-fill operator, number and amount, and MUST NOT click the final confirm button.
When automation fails it MUST fall back to copying the data to the clipboard and notifying the operator.
For print jobs it MUST download files through the signed URL, and open the print dialog with the chosen settings.
Bimovil credentials MUST exist only on the business PC.
`order.result` from the agent MUST include `operator_confirmed: true` and the operator decision (`COMPLETED`, `READY_FOR_PICKUP` or `FAILED` with reason).

#### Scenario: Pre-fill only
- GIVEN a dispatched Claro top-up for `3001234567` of 15000 COP
- WHEN the agent runs the top-up executor
- THEN the Bimovil form shows those values and no submission was made

### Requirement: Results SHALL survive disconnection

The agent MUST persist unsent `order.result` messages in a local outbox and flush them on reconnect.

#### Scenario: Result while offline
- GIVEN the operator completes an order while the socket is down
- WHEN the socket reconnects
- THEN the server receives the result once and the order is `COMPLETED`
