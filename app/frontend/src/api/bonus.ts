import { apiGet } from "./client";
import type { Bonus, BonusService } from "./types";

/** The signed-in customer's welcome bonus, or null for accounts without one. */
export function getMyBonus(): Promise<Bonus | null> {
  return apiGet<Bonus | null>("/bonus/me", { auth: true });
}

/** Validates a typed code for this kind of order; throws ApiError with a readable message. */
export function checkBonus(code: string, service: BonusService): Promise<Bonus> {
  const params = new URLSearchParams({ code: code.trim(), service });
  return apiGet<Bonus>(`/bonus/check?${params.toString()}`);
}
