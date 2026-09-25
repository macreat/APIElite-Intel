import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Store } from "../src/store.js";
import type { OrderResultMessage } from "../src/protocol.js";

let dataDir: string;

beforeEach(async () => {
  dataDir = await mkdtemp(path.join(tmpdir(), "agent-store-"));
});

afterEach(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

describe("Store", () => {
  it("persists processed idempotency keys atomically and reloads them", async () => {
    const store = new Store(dataDir);
    await store.load();
    expect(store.isKnown("key-1")).toBe(false);

    await store.markProcessed("key-1", "ord_1");
    expect(store.isKnown("key-1")).toBe(true);

    const reloaded = new Store(dataDir);
    await reloaded.load();
    expect(reloaded.isKnown("key-1")).toBe(true);

    const raw = JSON.parse(await readFile(path.join(dataDir, "processed.json"), "utf8"));
    expect(raw.processed["key-1"].orderId).toBe("ord_1");
  });

  it("persists the outbox and removes entries by result_id", async () => {
    const store = new Store(dataDir);
    await store.load();

    const result: OrderResultMessage = {
      type: "order.result",
      result_id: "result-1",
      order_id: "ord_1",
      status: "COMPLETED",
      reason: null,
      operator_confirmed: true,
    };
    await store.enqueueResult(result);
    expect(store.getOutbox()).toHaveLength(1);

    const reloaded = new Store(dataDir);
    await reloaded.load();
    expect(reloaded.getOutbox()).toHaveLength(1);
    expect(reloaded.getOutbox()[0].result_id).toBe("result-1");

    await reloaded.removeResult("result-1");
    expect(reloaded.getOutbox()).toHaveLength(0);

    const again = new Store(dataDir);
    await again.load();
    expect(again.getOutbox()).toHaveLength(0);
  });

  it("never leaves temp files behind after an atomic write", async () => {
    const store = new Store(dataDir);
    await store.load();
    await store.markProcessed("key-1", "ord_1");

    const files = await readdir(dataDir);
    for (const file of files) {
      expect(file.includes(".tmp-")).toBe(false);
    }
    expect(files).toContain("processed.json");
  });
});
