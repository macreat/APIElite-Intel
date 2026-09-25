import { readString, removeKey, writeString } from "../lib/storage";

/**
 * One Idempotency-Key per in-flight form submission. If a request fails and
 * the user retries the same form (network hiccup, timeout), the client
 * reuses the same key instead of minting a new one, so the server returns
 * the original order instead of creating a duplicate (RNF-07).
 * The key is cleared once the request finally succeeds.
 */

const PREFIX = "elite:idempotency:";

function randomKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `key-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function getIdempotencyKey(formId: string): string {
  const existing = readString("session", PREFIX + formId);
  if (existing) return existing;
  const created = randomKey();
  writeString("session", PREFIX + formId, created);
  return created;
}

export function clearIdempotencyKey(formId: string): void {
  removeKey("session", PREFIX + formId);
}
