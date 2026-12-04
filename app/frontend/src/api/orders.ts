import { apiGet, apiPost } from "./client";
import type { OrderSummary, TrackedOrder } from "./types";

export function trackOrder(trackingCode: string): Promise<TrackedOrder> {
  return apiGet<TrackedOrder>(`/orders/track/${trackingCode}`);
}

/** The customer tells the store the transfer was sent; staff verify it and confirm. */
export function reportTransfer(trackingCode: string): Promise<TrackedOrder> {
  return apiPost<TrackedOrder>(`/orders/track/${trackingCode}/transfer-reported`);
}

export function listMyOrders(): Promise<OrderSummary[]> {
  return apiGet<OrderSummary[]>("/orders/me", { auth: true });
}

export function getOrder(id: string): Promise<OrderSummary> {
  return apiGet<OrderSummary>(`/orders/${id}`, { auth: true });
}
