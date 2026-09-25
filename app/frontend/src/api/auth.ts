import { apiPost } from "./client";
import type { AuthTokens } from "./types";

export function requestOtp(phone: string): Promise<{ sent: boolean; dev_code?: string }> {
  return apiPost<{ sent: boolean; dev_code?: string }>("/auth/otp", { phone });
}

export function verifyOtp(phone: string, code: string): Promise<AuthTokens> {
  return apiPost<AuthTokens>("/auth/verify", { phone, code });
}

export function staffLogin(email: string, password: string): Promise<AuthTokens> {
  return apiPost<AuthTokens>("/auth/login", { email, password });
}

export function refreshTokens(refreshToken: string): Promise<AuthTokens> {
  return apiPost<AuthTokens>("/auth/refresh", { refresh_token: refreshToken });
}
