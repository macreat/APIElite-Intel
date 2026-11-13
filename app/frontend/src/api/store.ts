import { apiGet } from "./client";

export interface StoreContact {
  /** WhatsApp number in international digits (for example 573001234567), or null when the store has not set one. */
  whatsapp: string | null;
}

export function getStoreContact(): Promise<StoreContact> {
  return apiGet<StoreContact>("/store/contact");
}
