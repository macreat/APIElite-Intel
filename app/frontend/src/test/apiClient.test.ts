import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiPostIdempotent } from "../api/client";
import { clearIdempotencyKey, getIdempotencyKey } from "../api/idempotency";

function mockFetchOnce(response: unknown, ok = true) {
  return vi.fn().mockResolvedValue({
    ok,
    status: ok ? 200 : 500,
    text: async () => JSON.stringify(response),
  });
}

describe("idempotency key", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it("reuses the same key for repeated calls with the same form id", () => {
    const first = getIdempotencyKey("topup");
    const second = getIdempotencyKey("topup");
    expect(second).toBe(first);
  });

  it("mints a new key after the form is cleared", () => {
    const first = getIdempotencyKey("topup");
    clearIdempotencyKey("topup");
    const second = getIdempotencyKey("topup");
    expect(second).not.toBe(first);
  });

  it("keeps independent keys per form id", () => {
    const topupKey = getIdempotencyKey("topup");
    const printKey = getIdempotencyKey("print-job");
    expect(topupKey).not.toBe(printKey);
  });
});

describe("apiPostIdempotent", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const keyOf = (fetchMock: ReturnType<typeof vi.fn>, call: number) =>
    (fetchMock.mock.calls[call][1].headers as Record<string, string>)["Idempotency-Key"];

  it("reuses the key when the same order is retried after a failure", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500, text: async () => JSON.stringify({ error: { code: "x", message: "x" } }) })
      .mockResolvedValueOnce({ ok: true, status: 201, text: async () => JSON.stringify({ order_id: "ord_1" }) });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(apiPostIdempotent("/topups", { plan_id: "p1" }, "retry-test")).rejects.toThrow();
    await apiPostIdempotent("/topups", { plan_id: "p1" }, "retry-test");

    expect(keyOf(fetchMock, 1)).toBe(keyOf(fetchMock, 0));
  });

  it("gives every created order its own key, even an identical second order", async () => {
    // The bug: a second top-up in the same tab reused the key and got the first order's code.
    const fetchMock = mockFetchOnce({ order_id: "ord_1" });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await apiPostIdempotent("/topups", { plan_id: "p1", phone: "3009998877" }, "topup");
    await apiPostIdempotent("/topups", { plan_id: "p1", phone: "3009998877" }, "topup");

    expect(keyOf(fetchMock, 1)).not.toBe(keyOf(fetchMock, 0));
  });

  it("uses a new key for a different order after a failed attempt", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500, text: async () => "" });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(apiPostIdempotent("/topups", { plan_id: "p1", phone: "3009998877" }, "topup")).rejects.toThrow();
    await expect(apiPostIdempotent("/topups", { plan_id: "p2", phone: "3151112233" }, "topup")).rejects.toThrow();

    expect(keyOf(fetchMock, 1)).not.toBe(keyOf(fetchMock, 0));
  });
});
