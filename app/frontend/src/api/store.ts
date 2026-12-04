import { apiGet } from "./client";
import type { StoreInfo } from "./types";

export interface StoreContact {
  /** WhatsApp number in international digits (for example 573001234567), or null when the store has not set one. */
  whatsapp: string | null;
}

export function getStoreContact(): Promise<StoreContact> {
  return apiGet<StoreContact>("/store/contact");
}

export function getStoreInfo(): Promise<StoreInfo> {
  return apiGet<StoreInfo>("/store/info");
}
