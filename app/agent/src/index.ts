import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { loadConfig, type AgentConfig } from "./config.js";
import { createLogger, type Logger } from "./logger.js";
import { Store } from "./store.js";
import { Connection } from "./connection.js";
import {
  parseCatalogPayload,
  parseBemovilPayload,
  parsePrintPayload,
  parseTopupPayload,
  type CatalogPayload,
  type BemovilPayload,
  type OrderDispatchMessage,
  type OrderResultMessage,
  type PrintPayload,
  type ServiceType,
  type TopupPayload,
} from "./protocol.js";
import { closeBrowser, runTopupExecutor } from "./executors/topup.js";
import { runPrintExecutor } from "./executors/print.js";
import { runCatalogExecutor } from "./executors/catalog.js";
import { runBemovilExecutor } from "./executors/bemovil.js";
import { isTtyAvailable, promptOperatorDecision } from "./operator.js";

export interface AgentExecutors {
  /** Resolves with the prepared browser tab in desktop mode; the agent core does not need it. */
  topup: (config: AgentConfig, orderId: string, payload: TopupPayload, log: Logger) => Promise<unknown>;
  print: (config: AgentConfig, orderId: string, payload: PrintPayload, log: Logger) => Promise<string[]>;
  catalog: (config: AgentConfig, orderId: string, payload: CatalogPayload, log: Logger) => Promise<string>;
  bemovil: (config: AgentConfig, orderId: string, payload: BemovilPayload, log: Logger) => Promise<string>;
}

const defaultExecutors: AgentExecutors = {
  topup: runTopupExecutor,
  print: runPrintExecutor,
  catalog: runCatalogExecutor,
  bemovil: runBemovilExecutor,
};

export interface AgentDependencies {
  executors?: Partial<AgentExecutors>;
  isTtyAvailable?: () => boolean;
  promptOperatorDecision?: typeof promptOperatorDecision;
  log?: Logger;
}

export interface AgentRuntime {
  connection: Connection;
  store: Store;
  stop: () => void;
}

/**
 * Wires config, store, connection, executors and the operator prompt
 * together. Exported (rather than only run as a script) so tests can start a
 * real agent against an in-process ws server and inject test doubles.
 */
export async function startAgent(config: AgentConfig, deps: AgentDependencies = {}): Promise<AgentRuntime> {
  const log = deps.log ?? createLogger("agent");
  const executors: AgentExecutors = { ...defaultExecutors, ...deps.executors };
  const checkTty = deps.isTtyAvailable ?? isTtyAvailable;
  const askOperator = deps.promptOperatorDecision ?? promptOperatorDecision;

  if (!config.deviceToken) {
    log.error("ELITE_DEVICE_TOKEN is not set. The agent will not be able to authenticate.");
  }
  log.info(`Starting agent in ${config.mode} mode, connecting to ${config.serverUrl}`);

  const store = new Store(config.dataDir);
  await store.load();

  // Guards a dispatch still being executed from being re-run if the same
  // idempotency key arrives again before markProcessed's write has completed.
  const inFlight = new Set<string>();

  const connection: Connection = new Connection({
    serverUrl: config.serverUrl,
    token: config.deviceToken,
    agentVersion: config.agentVersion,
    log,
    events: {
      onWelcome: () => {
        for (const message of store.getOutbox()) {
          connection.send(message);
        }
      },
      onDispatch: (message) => {
        void handleDispatch(message);
      },
      onResultAccepted: (message) => {
        void store.removeResult(message.result_id);
        log.info(`Result ${message.result_id} accepted by server for order ${message.order_id}`);
      },
    },
  });

  async function handleDispatch(message: OrderDispatchMessage): Promise<void> {
    const { order_id: orderId, idempotency_key: idempotencyKey, service, payload } = message;

    if (store.isKnown(idempotencyKey) || inFlight.has(idempotencyKey)) {
      log.info(`Duplicate dispatch for ${idempotencyKey} (order ${orderId}); re-acking only.`);
      connection.send({ type: "order.ack", order_id: orderId, idempotency_key: idempotencyKey });
      return;
    }

    inFlight.add(idempotencyKey);
    try {
      await store.markProcessed(idempotencyKey, orderId);
      connection.send({ type: "order.ack", order_id: orderId, idempotency_key: idempotencyKey });

      await runExecutorFor(service, orderId, payload);
      await resolveOrder(orderId, service);
    } catch (err) {
      log.error(`Failed to process order ${orderId}: ${(err as Error).message}`);
    } finally {
      inFlight.delete(idempotencyKey);
    }
  }

  async function runExecutorFor(service: ServiceType, orderId: string, payload: unknown): Promise<void> {
    if (service === "topup") {
      await executors.topup(config, orderId, parseTopupPayload(payload), log);
    } else if (service === "print") {
      await executors.print(config, orderId, parsePrintPayload(payload), log);
    } else if (service === "bemovil") {
      await executors.bemovil(config, orderId, parseBemovilPayload(payload), log);
    } else {
      await executors.catalog(config, orderId, parseCatalogPayload(payload), log);
    }
  }

  async function resolveOrder(orderId: string, service: ServiceType): Promise<void> {
    if (!checkTty()) {
      log.info(`Order ${orderId} (${service}) prepared. Close it from the admin console.`);
      return;
    }

    const decision = await askOperator(orderId, service);
    const result: OrderResultMessage = {
      type: "order.result",
      result_id: randomUUID(),
      order_id: orderId,
      status: decision.status,
      reason: decision.reason ?? null,
      operator_confirmed: true,
    };
    await store.enqueueResult(result);
    connection.send(result);
  }

  connection.start();

  return {
    connection,
    store,
    stop: () => connection.stop(),
  };
}

function isRunningAsMain(): boolean {
  if (!process.argv[1]) {
    return false;
  }
  return import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isRunningAsMain()) {
  const bootLog = createLogger("agent");
  startAgent(loadConfig()).catch((err) => {
    bootLog.error(`Fatal error: ${(err as Error).message}`);
    process.exit(1);
  });

  const shutdown = () => {
    closeBrowser()
      .catch(() => undefined)
      .finally(() => process.exit(0));
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
