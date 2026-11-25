import { describe, expect, it } from "vitest";
import type { OrderSummary } from "../api/types";
import { computeQueueKpis } from "../lib/queueKpis";

const base: OrderSummary = {
  id: "o",
  service: "topup",
  status: "PENDING_OPERATOR",
  amount_cop: 10000,
  payment_method: "store",
  tracking_code: "AAAAAA",
  amount_due_cop: 10000,
  pickup_code: null,
  customer_name: null,
  customer_phone: null,
  created_at: "2026-09-29T15:00:00",
  updated_at: "2026-09-29T15:00:00",
};
const order = (patch: Partial<OrderSummary>): OrderSummary => ({ ...base, ...patch });

describe("computeQueueKpis", () => {
  const today = new Date("2026-09-29T18:00:00");

  it("counts the queue by status (spec scenario: Queue KPIs)", () => {
    const kpis = computeQueueKpis(
      [order({ status: "PENDING_OPERATOR" }), order({ status: "PENDING_OPERATOR" }), order({ status: "IN_PROGRESS" })],
      today,
    );
    expect(kpis.waiting).toBe(2);
    expect(kpis.inProgress).toBe(1);
    expect(kpis.readyForPickup).toBe(0);
  });

  it("sums only today's closed sales", () => {
    const kpis = computeQueueKpis(
      [
        order({ status: "COMPLETED", amount_cop: 15000 }),
        order({ status: "DELIVERED", amount_cop: 6000 }),
        order({ status: "COMPLETED", amount_cop: 99000, created_at: "2026-09-27T10:00:00" }),
        order({ status: "FAILED", amount_cop: 5000 }),
      ],
      today,
    );
    expect(kpis.salesToday).toBe(21000);
  });
});
