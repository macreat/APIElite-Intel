import { promises as fs } from "node:fs";
import path from "node:path";
import type { OrderResultMessage } from "./protocol.js";

export interface ProcessedEntry {
  orderId: string;
  seenAt: string;
}

interface ProcessedFileShape {
  processed: Record<string, ProcessedEntry>;
}

interface OutboxFileShape {
  outbox: OrderResultMessage[];
}

async function atomicWriteJson(filePath: string, data: unknown): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = path.join(
    dir,
    `.${path.basename(filePath)}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmpPath, filePath);
}

async function readJsonIfExists<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return fallback;
    }
    throw err;
  }
}

/**
 * Local persistence for the agent: processed idempotency keys and the result
 * outbox. Both files are written atomically (temp file + rename) so a crash
 * mid-write never leaves a corrupt store on disk.
 */
export class Store {
  private readonly processedPath: string;
  private readonly outboxPath: string;
  private processed = new Map<string, ProcessedEntry>();
  private outbox: OrderResultMessage[] = [];

  constructor(dataDir: string) {
    this.processedPath = path.join(dataDir, "processed.json");
    this.outboxPath = path.join(dataDir, "outbox.json");
  }

  async load(): Promise<void> {
    const processedFile = await readJsonIfExists<ProcessedFileShape>(this.processedPath, { processed: {} });
    this.processed = new Map(Object.entries(processedFile.processed ?? {}));

    const outboxFile = await readJsonIfExists<OutboxFileShape>(this.outboxPath, { outbox: [] });
    this.outbox = outboxFile.outbox ?? [];
  }

  isKnown(idempotencyKey: string): boolean {
    return this.processed.has(idempotencyKey);
  }

  async markProcessed(idempotencyKey: string, orderId: string): Promise<void> {
    this.processed.set(idempotencyKey, { orderId, seenAt: new Date().toISOString() });
    await atomicWriteJson(this.processedPath, { processed: Object.fromEntries(this.processed) });
  }

  async enqueueResult(message: OrderResultMessage): Promise<void> {
    this.outbox.push(message);
    await atomicWriteJson(this.outboxPath, { outbox: this.outbox });
  }

  async removeResult(resultId: string): Promise<void> {
    const before = this.outbox.length;
    this.outbox = this.outbox.filter((message) => message.result_id !== resultId);
    if (this.outbox.length !== before) {
      await atomicWriteJson(this.outboxPath, { outbox: this.outbox });
    }
  }

  getOutbox(): OrderResultMessage[] {
    return [...this.outbox];
  }
}
