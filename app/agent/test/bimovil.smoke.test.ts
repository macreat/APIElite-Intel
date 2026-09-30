/**
 * Bimovil selector smoke test (SPEC §14: "test de humo diario del flujo Bimóvil").
 *
 * Runs the real desktop executor against a live form and proves two things:
 * the selectors still fill every field, and the agent never submits.
 * Opt-in: set BIMOVIL_SMOKE_URL (for example http://localhost:3300/sandbox/bimovil).
 * Against the real Bimovil, also set DATA_DIR to the agent's data folder so the logged-in
 * profile is used, and stop the running agent first (a profile opens in one browser at a time).
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { createLogger } from "../src/logger.js";
import { closeBrowser, runTopupExecutor } from "../src/executors/topup.js";

const url = process.env.BIMOVIL_SMOKE_URL;

describe.skipIf(!url)("Bimovil pre-fill smoke test", () => {
  const config = {
    ...loadConfig({
      AGENT_MODE: "desktop",
      BIMOVIL_URL: url,
      AGENT_BROWSER_HEADLESS: "true",
      AGENT_BROWSER_PATH: process.env.AGENT_BROWSER_PATH,
    }),
    // With DATA_DIR the test reuses the operator's browser profile (and its open Bimovil
    // session); without it, a throwaway profile is enough for the practice page.
    dataDir: process.env.DATA_DIR || mkdtempSync(path.join(tmpdir(), "elite-agent-smoke-")),
  };
  const log = createLogger("smoke");

  afterAll(async () => {
    await closeBrowser();
  });

  it("pre-fills consecutive top-ups in their own tabs and never submits", async () => {
    const orders = [
      { operator: "claro", phone: "3001234567", amount_cop: 15000 },
      { operator: "tigo", phone: "3109876543", amount_cop: 5000 },
    ];
    for (const [index, payload] of orders.entries()) {
      const page = await runTopupExecutor(config, `ord_smoke_${index}`, payload as never, log);
      expect(page, "executor fell back to the clipboard").toBeTruthy();
      if (!page) return;
      expect(await page.inputValue("#operator")).toBe(payload.operator);
      expect(await page.inputValue("#phone")).toBe(payload.phone);
      expect(await page.inputValue("#amount")).toBe(String(payload.amount_cop));
      await page.waitForTimeout(300);
      expect(await page.getByTestId("practice-submitted").count()).toBe(0);
    }
  }, 60_000);
});
