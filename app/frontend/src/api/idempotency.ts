import { readJSON, removeKey, writeJSON } from "../lib/storage";

/**
 * One Idempotency-Key per order being placed. If the request fails and the customer retries
 * the SAME order (network hiccup, timeout), the key is reused so the server returns that order
 * instead of creating a duplicate (RNF-07).
 *
 * Two rules keep every new order unique:
 * - the key is tied to the order's content, so a different order (another number, plan or
 *   amount) always gets a new key, even after a failed attempt;
 * - the key is dropped as soon as the order is created, so the next order in the same tab
 *   gets a new key even when it is identical (the same top-up twice is two orders).
 */

const PREFIX = "elite:idempotency:";

interface StoredKey {
  key: string;
  fingerprint: string;
}

function randomKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `key-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/** A stable text for the order's content: same order, same text. */
export function fingerprintOf(body: unknown): string {
  return JSON.stringify(body ?? null);
}

export function getIdempotencyKey(formId: string, fingerprint = ""): string {
  const existing = readJSON<StoredKey>("session", PREFIX + formId);
  if (existing?.key && existing.fingerprint === fingerprint) return existing.key;
  const created: StoredKey = { key: randomKey(), fingerprint };
  writeJSON("session", PREFIX + formId, created);
  return created.key;
}

export function clearIdempotencyKey(formId: string): void {
  removeKey("session", PREFIX + formId);
}
