import { apiGet, apiPatch, apiPost, getStoredAuth } from "./client";
import type { AuthTokens, AuthUser } from "./types";

export interface OtpResult {
  sent: boolean;
  /** "whatsapp" or "sms"; null when no channel is connected. */
  channel: "whatsapp" | "sms" | null;
  dev_code?: string | null;
}

export function requestOtp(phone: string): Promise<OtpResult> {
  return apiPost<OtpResult>("/auth/otp", { phone });
}

export function verifyOtp(phone: string, code: string): Promise<AuthTokens> {
  return apiPost<AuthTokens>("/auth/verify", { phone, code });
}

/** Email or Colombian mobile, plus password. Staff use their email. */
export function login(identifier: string, password: string): Promise<AuthTokens> {
  return apiPost<AuthTokens>("/auth/login", { identifier, password });
}

export function staffLogin(email: string, password: string): Promise<AuthTokens> {
  return login(email, password);
}

export interface RegisterPayload {
  name: string;
  phone: string;
  email: string;
  password: string;
  accepts_offers: boolean;
  accepts_privacy: boolean;
}

export function register(payload: RegisterPayload): Promise<AuthTokens> {
  return apiPost<AuthTokens>("/auth/register", payload);
}

/** Ends this device's session on the server; local sign-out happens regardless. */
export async function logoutRemote(): Promise<void> {
  const refresh = getStoredAuth()?.refresh_token;
  if (!refresh) return;
  try {
    await apiPost<void>("/auth/logout", { refresh_token: refresh });
  } catch {
    // offline: the token expires on its own
  }
}

export function getMe(): Promise<AuthUser> {
  return apiGet<AuthUser>("/auth/me", { auth: true });
}

export function updateMe(body: { name?: string; email?: string; accepts_offers?: boolean }): Promise<AuthUser> {
  return apiPatch<AuthUser>("/auth/me", body, { auth: true });
}

export function changePassword(current_password: string, new_password: string): Promise<void> {
  return apiPost<void>("/auth/password", { current_password, new_password }, { auth: true });
}
