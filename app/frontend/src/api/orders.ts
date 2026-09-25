import { apiGet } from "./client";
import type { OrderSummary, TrackedOrder } from "./types";

export function trackOrder(trackingCode: string): Promise<TrackedOrder> {
  return apiGet<TrackedOrder>(`/orders/track/${trackingCode}`);
}

export function listMyOrders(): Promise<OrderSummary[]> {
  return apiGet<OrderSummary[]>("/orders/me", { auth: true });
}

export function getOrder(id: string): Promise<OrderSummary> {
  return apiGet<OrderSummary>(`/orders/${id}`, { auth: true });
}
