import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Connection } from "../src/connection.js";
import { Store } from "../src/store.js";
import { createLogger } from "../src/logger.js";
import { startFakeServer, type FakeServer } from "./helpers.js";
import type { OrderResultMessage } from "../src/protocol.js";

let server: FakeServer | undefined;
let dataDir: string | undefined;
let connection: Connection | undefined;

afterEach(async () => {
  connection?.stop();
  await server?.close();
  if (dataDir) {
    await rm(dataDir, { recursive: true, force: true });
  }
  server = undefined;
  dataDir = undefined;
  connection = undefined;
});

describe("Connection + Store integration", () => {
  it("flushes the outbox after welcome and removes the entry once accepted", async () => {
    server = await startFakeServer();
    dataDir = await mkdtemp(path.join(tmpdir(), "agent-conn-"));

    const store = new Store(dataDir);
    await store.load();
    const pending: OrderResultMessage = {
      type: "order.result",
      result_id: "result-42",
      order_id: "ord_42",
      status: "COMPLETED",
      reason: null,
      operator_confirmed: true,
    };
    await store.enqueueResult(pending);

    server.wss.on("connection", (socket) => {
      socket.on("message", (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === "hello") {
          socket.send(JSON.stringify({ type: "welcome", device_id: "dev-1", heartbeat_interval_s: 15 }));
        }
      });
    });

    connection = new Connection({
      serverUrl: `ws://localhost:${server.port}`,
      token: "test-token",
      agentVersion: "0.1.0-test",
      log: createLogger("test"),
      events: {
        onWelcome: () => {
          for (const message of store.getOutbox()) {
            connection?.send(message);
          }
        },
        onResultAccepted: (msg) => {
          void store.removeResult(msg.result_id);
        },
      },
    });

    connection.start();

    const flushed = await server.waitForMessage(
      (m) => m.type === "order.result" && m.result_id === "result-42",
    );
    expect(flushed.operator_confirmed).toBe(true);
    expect(flushed.status).toBe("COMPLETED");
    expect(store.getOutbox()).toHaveLength(1); // not yet removed until accepted

    server.broadcast({ type: "order.result.accepted", result_id: "result-42", order_id: "ord_42" });

    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(store.getOutbox()).toHaveLength(0);

    const reloaded = new Store(dataDir);
    await reloaded.load();
    expect(reloaded.getOutbox()).toHaveLength(0);
  });

  it("does not send hello frames that reveal the device token in plain reconnection logs", async () => {
    server = await startFakeServer();

    const infoLines: string[] = [];
    server.wss.on("connection", (socket) => {
      socket.on("message", (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === "hello") {
          socket.send(JSON.stringify({ type: "welcome", device_id: "dev-2", heartbeat_interval_s: 15 }));
        }
      });
    });

    connection = new Connection({
      serverUrl: `ws://localhost:${server.port}`,
      token: "super-secret-token",
      agentVersion: "0.1.0-test",
      log: {
        info: (message: string) => infoLines.push(message),
        error: (message: string) => infoLines.push(message),
      },
      events: {},
    });

    connection.start();
    await server.waitForMessage((m) => m.type === "hello");

    for (const line of infoLines) {
      expect(line.includes("super-secret-token")).toBe(false);
    }
  });
});
