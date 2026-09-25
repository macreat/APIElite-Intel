import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { startAgent, type AgentRuntime } from "../src/index.js";
import { loadConfig } from "../src/config.js";
import { startFakeServer, type FakeServer } from "./helpers.js";

let server: FakeServer | undefined;
let dataDir: string | undefined;
let runtime: AgentRuntime | undefined;

function wireWelcome(server: FakeServer): void {
  server.wss.on("connection", (socket) => {
    socket.on("message", (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.type === "hello") {
        socket.send(JSON.stringify({ type: "welcome", device_id: "dev-1", heartbeat_interval_s: 15 }));
      }
    });
  });
}

afterEach(async () => {
  runtime?.stop();
  await server?.close();
  if (dataDir) {
    await rm(dataDir, { recursive: true, force: true });
  }
  server = undefined;
  dataDir = undefined;
  runtime = undefined;
});

describe("startAgent dispatch handling", () => {
  it("only re-acks a duplicate idempotency key and does not run the executor again", async () => {
    server = await startFakeServer();
    dataDir = await mkdtemp(path.join(tmpdir(), "agent-dispatch-"));
    wireWelcome(server);

    let catalogCalls = 0;
    const config = loadConfig({
      ELITE_SERVER_URL: `ws://localhost:${server.port}`,
      ELITE_DEVICE_TOKEN: "test-token",
      AGENT_MODE: "dry-run",
      DATA_DIR: dataDir,
    } as NodeJS.ProcessEnv);

    runtime = await startAgent(config, {
      isTtyAvailable: () => false,
      executors: {
        catalog: async () => {
          catalogCalls += 1;
          return "prepared/pick-list.txt";
        },
      },
    });

    const dispatch = {
      type: "order.dispatch",
      order_id: "ord_1",
      service: "catalog",
      payload: { items: [{ sku: "sku-1", name: "Item", quantity: 1 }] },
      idempotency_key: "idem-1",
      issued_at: new Date().toISOString(),
    };

    await server.waitForMessage((m) => m.type === "hello");
    server.broadcast(dispatch);
    await server.waitForMessage((m) => m.type === "order.ack" && m.idempotency_key === "idem-1");

    server.broadcast(dispatch);
    await new Promise((resolve) => setTimeout(resolve, 200));

    const acks = server.received.filter((m) => m.type === "order.ack" && m.idempotency_key === "idem-1");
    expect(acks.length).toBe(2);
    expect(catalogCalls).toBe(1);
  });

  it("sends order.result carrying operator_confirmed: true after the operator decides", async () => {
    server = await startFakeServer();
    dataDir = await mkdtemp(path.join(tmpdir(), "agent-result-"));
    wireWelcome(server);

    const config = loadConfig({
      ELITE_SERVER_URL: `ws://localhost:${server.port}`,
      ELITE_DEVICE_TOKEN: "test-token",
      AGENT_MODE: "dry-run",
      DATA_DIR: dataDir,
    } as NodeJS.ProcessEnv);

    runtime = await startAgent(config, {
      isTtyAvailable: () => true,
      promptOperatorDecision: async () => ({ status: "READY_FOR_PICKUP" }),
      executors: {
        catalog: async () => "prepared/pick-list.txt",
      },
    });

    const dispatch = {
      type: "order.dispatch",
      order_id: "ord_2",
      service: "catalog",
      payload: { items: [{ sku: "sku-1", name: "Item", quantity: 1 }] },
      idempotency_key: "idem-2",
      issued_at: new Date().toISOString(),
    };

    await server.waitForMessage((m) => m.type === "hello");
    server.broadcast(dispatch);
    const result = await server.waitForMessage((m) => m.type === "order.result" && m.order_id === "ord_2");

    expect(result.operator_confirmed).toBe(true);
    expect(result.status).toBe("READY_FOR_PICKUP");
    expect(typeof result.result_id).toBe("string");
    expect(result.result_id.length).toBeGreaterThan(0);
  });
});
