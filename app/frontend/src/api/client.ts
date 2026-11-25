import { clearIdempotencyKey, fingerprintOf, getIdempotencyKey } from "./idempotency";
import { readJSON, writeJSON, removeKey } from "../lib/storage";
import type { ApiErrorBody } from "./types";

const API_BASE = "/api/v1";
const AUTH_KEY = "elite:auth";

export class ApiError extends Error {
  status: number;
  code: string;
  field: string | null;

  constructor(status: number, code: string, message: string, field: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

export interface StoredAuth {
  access_token: string;
  refresh_token: string;
}

export function getStoredAuth(): StoredAuth | null {
  return readJSON<StoredAuth>("local", AUTH_KEY);
}

export function setStoredAuth(auth: StoredAuth | null): void {
  if (auth) writeJSON("local", AUTH_KEY, auth);
  else removeKey("local", AUTH_KEY);
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE" | "PUT";
  body?: unknown;
  headers?: Record<string, string>;
  auth?: boolean;
  raw?: boolean;
}

/** Fired when the session can no longer be renewed, so the app can sign the user out. */
export const AUTH_EXPIRED_EVENT = "elite:auth-expired";
/** Fired after a silent refresh, with the fresh user in `detail`. */
export const AUTH_REFRESHED_EVENT = "elite:auth-refreshed";

let refreshing: Promise<boolean> | null = null;

/**
 * Trade the refresh token for a new pair, once at a time: refresh tokens rotate, so two
 * parallel refreshes would make the server see a reused token and end the session.
 */
export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    const stored = getStoredAuth();
    if (!stored?.refresh_token) return false;
    try {
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: stored.refresh_token }),
      });
      if (!response.ok) {
        setStoredAuth(null);
        window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
        return false;
      }
      const tokens = await response.json();
      setStoredAuth({ access_token: tokens.access_token, refresh_token: tokens.refresh_token });
      window.dispatchEvent(new CustomEvent(AUTH_REFRESHED_EVENT, { detail: tokens.user }));
      return true;
    } catch {
      return false; // offline: keep the session, the next call retries
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function request<T>(path: string, options: RequestOptions = {}, retried = false): Promise<T> {
  const headers: Record<string, string> = { ...options.headers };
  let body: BodyInit | undefined;

  if (options.body !== undefined && !options.raw) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  } else if (options.raw) {
    body = options.body as BodyInit;
  }

  const stored = getStoredAuth();
  if (options.auth || stored?.access_token) {
    // Signed-in customers also send the token on public endpoints, so their orders are linked.
    if (stored?.access_token) headers.Authorization = `Bearer ${stored.access_token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
      body,
    });
  } catch {
    throw new ApiError(0, "network_error", "No hay conexión con la tienda. Revisa tu internet e intenta de nuevo.");
  }

  if (response.status === 401 && options.auth && !retried && stored?.refresh_token) {
    if (await refreshSession()) return request<T>(path, options, true);
  }

  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON: a proxy's error page while the server restarts. Handled as an error below.
    if (response.ok) throw new ApiError(response.status, "invalid_response", "Ocurrió un error inesperado. Intenta de nuevo.");
  }

  if (!response.ok) {
    const errorBody = data as ApiErrorBody | null;
    const err = errorBody?.error ?? {
      code: "unknown_error",
      message: "Ocurrió un error inesperado. Intenta de nuevo.",
      field: null,
    };
    throw new ApiError(response.status, err.code, err.message, err.field ?? null);
  }

  return data as T;
}

export function apiGet<T>(path: string, opts: Pick<RequestOptions, "auth"> = {}): Promise<T> {
  return request<T>(path, { method: "GET", ...opts });
}

export function apiPost<T>(
  path: string,
  body?: unknown,
  opts: Pick<RequestOptions, "auth" | "headers"> = {},
): Promise<T> {
  return request<T>(path, { method: "POST", body, ...opts });
}

/**
 * POST that creates an order with an Idempotency-Key. Retrying the same order after a failure
 * reuses the key; once the order is created the key is dropped, so the next order (even an
 * identical one) is a new order with its own tracking code.
 */
export async function apiPostIdempotent<T>(
  path: string,
  body: unknown,
  formId: string,
  opts: Pick<RequestOptions, "auth"> = {},
): Promise<T> {
  const key = getIdempotencyKey(formId, fingerprintOf(body));
  const result = await request<T>(path, {
    method: "POST",
    body,
    headers: { "Idempotency-Key": key },
    ...opts,
  });
  clearIdempotencyKey(formId);
  return result;
}

export function apiPatch<T>(path: string, body?: unknown, opts: Pick<RequestOptions, "auth"> = {}): Promise<T> {
  return request<T>(path, { method: "PATCH", body, ...opts });
}

export function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: "PUT", body, auth: true });
}

export function apiDelete<T>(path: string, opts: Pick<RequestOptions, "auth"> = {}): Promise<T> {
  return request<T>(path, { method: "DELETE", ...opts });
}

export function apiPutRaw<T>(path: string, body: BodyInit): Promise<T> {
  return request<T>(path, { method: "PUT", body, raw: true });
}

export { API_BASE };
