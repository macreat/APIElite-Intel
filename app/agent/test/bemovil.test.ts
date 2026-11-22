import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runBemovilExecutor } from "../src/executors/bemovil.js";
import { parseBemovilPayload } from "../src/protocol.js";
import type { AgentConfig } from "../src/config.js";

const silent = { info: () => undefined, warn: () => undefined, error: () => undefined, debug: () => undefined };

describe("bemovil executor", () => {
  it("writes a work sheet with everything the operator types in Bemóvil", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "agent-bemovil-"));
    const payload = parseBemovilPayload({
      category_id: "soat",
      category_name: "SOAT",
      product_id: "soat-moto",
      product_name: "SOAT moto",
      reference: "ABC12D",
      details: null,
      price_mode: "quote",
      amount_cop: 0,
      customer_phone: "3245710972",
    });
    const sheet = await runBemovilExecutor({ dataDir } as AgentConfig, "ord_1", payload, silent as never);
    const content = await readFile(sheet, "utf8");
    expect(content).toContain("SOAT moto");
    expect(content).toContain("Referencia: ABC12D");
    expect(content).toContain("Valor: por cotizar");
    expect(content).toContain("3245710972");
  });
});
