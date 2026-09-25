import { promises as fs } from "node:fs";
import path from "node:path";
import type { AgentConfig } from "../config.js";
import type { Logger } from "../logger.js";
import type { CatalogPayload } from "../protocol.js";

/**
 * Catalog executor. Logs the pick list for the operator and writes it to
 * DATA_DIR/prepared/<order_id>/pick-list.txt so it can be printed or read
 * from the counter, regardless of agent mode.
 *
 * Note: design.md's src/ layout for app/agent lists only executors/topup.ts
 * and executors/print.ts. This file was added because the work order
 * (tasks/wo-agent.md) explicitly requires catalog pick-list behaviour that
 * has no other home in that layout.
 */
export async function runCatalogExecutor(
  config: AgentConfig,
  orderId: string,
  payload: CatalogPayload,
  log: Logger,
): Promise<string> {
  const targetDir = path.join(config.dataDir, "prepared", orderId);
  await fs.mkdir(targetDir, { recursive: true });

  const header = payload.pickup_code
    ? `Pedido ${orderId} - codigo de recogida ${payload.pickup_code}`
    : `Pedido ${orderId}`;
  const lines = payload.items.map((item) => `${item.quantity} x ${item.name} (${item.sku})`);
  const content = [header, ...lines].join("\n");

  const pickListPath = path.join(targetDir, "pick-list.txt");
  await fs.writeFile(pickListPath, content, "utf8");
  log.info(`Pick list for order ${orderId}:\n${content}`);
  return pickListPath;
}
