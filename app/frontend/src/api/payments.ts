import { apiGet, apiPost } from "./client";
import type { SandboxPaymentSummary } from "./types";

export function getSandboxCheckout(token: string): Promise<SandboxPaymentSummary> {
  return apiGet<SandboxPaymentSummary>(`/payments/sandbox/${token}`);
}

export function decideSandboxCheckout(
  token: string,
  decision: "approve" | "decline",
): Promise<{ status: string }> {
  return apiPost<{ status: string }>(`/payments/sandbox/${token}`, { decision });
}
