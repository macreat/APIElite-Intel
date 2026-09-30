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

export interface PaymentMethods {
  store: boolean;
  online: boolean;
}

/** Online payment is switched off in production until a real gateway replaces the sandbox. */
export function getPaymentMethods(): Promise<PaymentMethods> {
  return apiGet<PaymentMethods>("/payments/methods");
}
