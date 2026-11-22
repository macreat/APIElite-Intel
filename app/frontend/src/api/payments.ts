import { apiGet, apiPost } from "./client";
import type { PaymentMethods, SandboxPaymentSummary } from "./types";

export function getSandboxCheckout(token: string): Promise<SandboxPaymentSummary> {
  return apiGet<SandboxPaymentSummary>(`/payments/sandbox/${token}`);
}

export function decideSandboxCheckout(
  token: string,
  decision: "approve" | "decline",
): Promise<{ status: string }> {
  return apiPost<{ status: string }>(`/payments/sandbox/${token}`, { decision });
}

export type { PaymentMethods };

/**
 * What the storefront may offer: in the store and cash on delivery always; bank transfer when
 * the store configured its account; online only once a real gateway replaces the sandbox.
 */
export function getPaymentMethods(): Promise<PaymentMethods> {
  return apiGet<PaymentMethods>("/payments/methods");
}
