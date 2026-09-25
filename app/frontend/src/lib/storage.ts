/**
 * localStorage / sessionStorage wrappers that never throw: private browsing,
 * quota errors and disabled storage all degrade to a no-op.
 */

function safeStorage(kind: "local" | "session"): Storage | null {
  try {
    const storage = kind === "local" ? window.localStorage : window.sessionStorage;
    const probeKey = "__elite_probe__";
    storage.setItem(probeKey, "1");
    storage.removeItem(probeKey);
    return storage;
  } catch {
    return null;
  }
}

export function readJSON<T>(kind: "local" | "session", key: string): T | null {
  const storage = safeStorage(kind);
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeJSON(kind: "local" | "session", key: string, value: unknown): void {
  const storage = safeStorage(kind);
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or unavailable: silently skip persistence
  }
}

export function removeKey(kind: "local" | "session", key: string): void {
  const storage = safeStorage(kind);
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // ignore
  }
}

export function readString(kind: "local" | "session", key: string): string | null {
  const storage = safeStorage(kind);
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

export function writeString(kind: "local" | "session", key: string, value: string): void {
  const storage = safeStorage(kind);
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    // ignore
  }
}
