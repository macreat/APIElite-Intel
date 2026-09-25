import { promises as fs } from "node:fs";
import path from "node:path";
import type { AgentConfig } from "../config.js";
import type { Logger } from "../logger.js";
import type { TopupPayload } from "../protocol.js";
import type { BrowserContext, Page } from "playwright";

/**
 * One browser for the whole agent session, one tab per order. A persistent
 * profile can only be opened once, so launching per order would fail from the
 * second top-up on. If the operator closes the window, the next order reopens it.
 */
let contextPromise: Promise<BrowserContext> | null = null;

async function getContext(config: AgentConfig): Promise<BrowserContext> {
  if (!contextPromise) {
    contextPromise = (async () => {
      const { chromium } = await import("playwright");
      const profileDir = path.join(config.dataDir, "browser-profile");
      await fs.mkdir(profileDir, { recursive: true });
      const context = await chromium.launchPersistentContext(profileDir, {
        headless: config.browserHeadless,
        executablePath: config.browserExecutablePath,
      });
      context.on("close", () => {
        contextPromise = null;
      });
      return context;
    })().catch((err) => {
      contextPromise = null;
      throw err;
    });
  }
  return contextPromise;
}

/** Closes the shared browser (agent shutdown and tests). */
export async function closeBrowser(): Promise<void> {
  const pending = contextPromise;
  contextPromise = null;
  if (pending) await (await pending).close();
}

/**
 * Top-up executor. In desktop mode it pre-fills the Bimovil form through a
 * persistent Playwright browser profile and NEVER clicks submit; the operator
 * reviews and confirms manually. On any automation failure it falls back to
 * copying "operador numero valor" to the clipboard.
 * In dry-run mode it only logs the pre-fill it would perform.
 */
export async function runTopupExecutor(
  config: AgentConfig,
  orderId: string,
  payload: TopupPayload,
  log: Logger,
): Promise<Page | void> {
  if (config.mode !== "desktop") {
    log.info(
      `[dry-run] would pre-fill Bimovil for order ${orderId}: operator=${payload.operator} ` +
        `phone=${payload.phone} amount=${payload.amount_cop ?? "unknown"}`,
    );
    return;
  }

  try {
    return await runDesktopTopup(config, orderId, payload, log);
  } catch (err) {
    log.error(`Top-up automation failed for order ${orderId}: ${(err as Error).message}`);
    await fallbackToClipboard(payload, log);
  }
}

async function runDesktopTopup(
  config: AgentConfig,
  orderId: string,
  payload: TopupPayload,
  log: Logger,
): Promise<Page> {
  const context = await getContext(config);
  const page = await context.newPage();
  await page.goto(config.bimovilUrl);
  await page.selectOption(config.bimovilSelectors.operator, payload.operator);
  await page.fill(config.bimovilSelectors.phone, payload.phone);
  await page.fill(config.bimovilSelectors.amount, String(payload.amount_cop ?? ""));

  log.info(
    `Bimovil pre-filled for order ${orderId} (operator=${payload.operator}, phone=${payload.phone}). ` +
      "The operator must review and submit manually; the agent never clicks confirm.",
  );
  await page.bringToFront();
  return page;
}

async function fallbackToClipboard(payload: TopupPayload, log: Logger): Promise<void> {
  const text = `${payload.operator} ${payload.phone} ${payload.amount_cop ?? ""}`.trim();
  try {
    const clipboardy = await import("clipboardy");
    await clipboardy.default.write(text);
    log.info(`Copied "${text}" to the clipboard. Complete the top-up manually in Bimovil.`);
  } catch {
    log.error(`Clipboard is unavailable. Enter this manually in Bimovil: ${text}`);
  }
}
