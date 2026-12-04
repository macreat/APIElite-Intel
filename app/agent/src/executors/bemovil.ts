import { promises as fs } from "node:fs";
import path from "node:path";
import type { AgentConfig } from "../config.js";
import type { Logger } from "../logger.js";
import type { BemovilPayload } from "../protocol.js";

/**
 * Bemóvil service executor (SOAT, bills, Registraduría, pins...). Bemóvil has a different
 * form per service, so nothing is pre-filled: the agent writes a work sheet with everything
 * the operator types in the backoffice, to DATA_DIR/prepared/<order_id>/bemovil.txt, and
 * logs it. The operator completes the sale and closes the order from the console.
 */
export async function runBemovilExecutor(
  config: AgentConfig,
  orderId: string,
  payload: BemovilPayload,
  log: Logger,
): Promise<string> {
  const targetDir = path.join(config.dataDir, "prepared", orderId);
  await fs.mkdir(targetDir, { recursive: true });

  const amount = payload.amount_cop ? `$${payload.amount_cop.toLocaleString("es-CO")}` : "por cotizar";
  const lines = [
    `Pedido ${orderId}: ${payload.category_name}`,
    `Producto: ${payload.product_name}`,
    `Referencia: ${payload.reference ?? "sin referencia"}`,
    `Valor: ${amount}`,
    payload.details ? `Detalle: ${payload.details}` : null,
    payload.customer_phone ? `Celular del cliente: ${payload.customer_phone}` : null,
  ].filter(Boolean);
  const content = lines.join("\n");

  const sheetPath = path.join(targetDir, "bemovil.txt");
  await fs.writeFile(sheetPath, content, "utf8");
  log.info(`Bemóvil work sheet for order ${orderId}:\n${content}`);
  return sheetPath;
}
