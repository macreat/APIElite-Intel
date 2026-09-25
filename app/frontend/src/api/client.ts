import { getIdempotencyKey } from "./idempotency";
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

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { ...options.headers };
  let body: BodyInit | undefined;

  if (options.body !== undefined && !options.raw) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  } else if (options.raw) {
    body = options.body as BodyInit;
  }

  if (options.auth) {
    const stored = getStoredAuth();
    if (stored?.access_token) headers.Authorization = `Bearer ${stored.access_token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? "GET",
    headers,
    body,
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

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
 * POST that carries an Idempotency-Key derived from a stable `formId`.
 * Retrying the same logical submission reuses the key; call
 * `resetIdempotency` once the request succeeds so a *new* submission
 * (e.g. a second top-up) gets a fresh key.
 */
export function apiPostIdempotent<T>(
  path: string,
  body: unknown,
  formId: string,
  opts: Pick<RequestOptions, "auth"> = {},
): Promise<T> {
  const key = getIdempotencyKey(formId);
  return request<T>(path, {
    method: "POST",
    body,
    headers: { "Idempotency-Key": key },
    ...opts,
  });
}

export function apiPatch<T>(path: string, body?: unknown, opts: Pick<RequestOptions, "auth"> = {}): Promise<T> {
  return request<T>(path, { method: "PATCH", body, ...opts });
}

export function apiDelete<T>(path: string, opts: Pick<RequestOptions, "auth"> = {}): Promise<T> {
  return request<T>(path, { method: "DELETE", ...opts });
}

export function apiPutRaw<T>(path: string, body: BodyInit): Promise<T> {
  return request<T>(path, { method: "PUT", body, raw: true });
}

export { API_BASE };
