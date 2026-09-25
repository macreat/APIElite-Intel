import { apiGet, apiPostIdempotent } from "./client";
import type { CreateOrderResponse, CreateTopupPayload, Operator, Plan } from "./types";

export function listOperators(): Promise<Operator[]> {
  return apiGet<Operator[]>("/topups/operators");
}

export function listPlans(operatorId: string): Promise<Plan[]> {
  return apiGet<Plan[]>(`/topups/operators/${operatorId}/plans`);
}

export function createTopup(payload: CreateTopupPayload, formId = "topup"): Promise<CreateOrderResponse> {
  return apiPostIdempotent<CreateOrderResponse>("/topups", payload, formId);
}
