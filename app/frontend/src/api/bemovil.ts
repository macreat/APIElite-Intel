import { apiGet, apiPostIdempotent } from "./client";
import type { BemovilCategory, BemovilRequestPayload, CreateOrderResponse } from "./types";

export function listBemovilServices(): Promise<{ categories: BemovilCategory[] }> {
  return apiGet<{ categories: BemovilCategory[] }>("/bemovil/services");
}

export function requestBemovilService(payload: BemovilRequestPayload, formId: string): Promise<CreateOrderResponse> {
  return apiPostIdempotent<CreateOrderResponse>("/bemovil/requests", payload, formId);
}
