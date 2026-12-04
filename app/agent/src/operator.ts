import * as readline from "node:readline/promises";
import type { OrderResultStatus, ServiceType } from "./protocol.js";

export interface OperatorDecision {
  status: OrderResultStatus;
  reason?: string;
}

const PROMPTS: Record<ServiceType, string> = {
  topup: "[c] completar  [f] fallida",
  print: "[l] listo para recoger  [f] fallida",
  catalog: "[l] listo para recoger  [f] fallida",
  bemovil: "[c] completar  [f] fallida",
};

const VALID_KEYS: Record<ServiceType, Record<string, OrderResultStatus>> = {
  topup: { c: "COMPLETED", f: "FAILED" },
  print: { l: "READY_FOR_PICKUP", f: "FAILED" },
  catalog: { l: "READY_FOR_PICKUP", f: "FAILED" },
  bemovil: { c: "COMPLETED", f: "FAILED" },
};

/** True when stdin is a TTY, meaning the operator can be prompted here. */
export function isTtyAvailable(): boolean {
  return Boolean(process.stdin.isTTY);
}

/**
 * Prompts the operator for the terminal decision of an order, offering only
 * the valid terminals for the given service. Asks for a reason on failure.
 */
export async function promptOperatorDecision(
  orderId: string,
  service: ServiceType,
): Promise<OperatorDecision> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const validKeys = VALID_KEYS[service];
    let chosenKey: string | undefined;
    while (!chosenKey) {
      const answer = await rl.question(`Orden ${orderId} (${service}) ${PROMPTS[service]}: `);
      const trimmed = answer.trim().toLowerCase();
      if (trimmed in validKeys) {
        chosenKey = trimmed;
      } else {
        console.log("Opcion invalida, intenta de nuevo.");
      }
    }

    const status = validKeys[chosenKey];
    let reason: string | undefined;
    if (status === "FAILED") {
      reason = (await rl.question("Motivo de la falla: ")).trim();
    }
    return { status, reason };
  } finally {
    rl.close();
  }
}
