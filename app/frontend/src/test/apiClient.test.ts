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

  it("sends the same Idempotency-Key header when a request is retried", async () => {
    const fetchMock = mockFetchOnce({ order_id: "ord_1" });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await apiPostIdempotent("/topups", { plan_id: "p1" }, "retry-test");
    await apiPostIdempotent("/topups", { plan_id: "p1" }, "retry-test");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstHeaders = fetchMock.mock.calls[0][1].headers as Record<string, string>;
    const secondHeaders = fetchMock.mock.calls[1][1].headers as Record<string, string>;
    expect(secondHeaders["Idempotency-Key"]).toBe(firstHeaders["Idempotency-Key"]);
  });

  it("mints a fresh key once the form id is cleared after success", async () => {
    const fetchMock = mockFetchOnce({ order_id: "ord_1" });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await apiPostIdempotent("/topups", { plan_id: "p1" }, "fresh-test");
    clearIdempotencyKey("fresh-test");
    await apiPostIdempotent("/topups", { plan_id: "p1" }, "fresh-test");

    const firstHeaders = fetchMock.mock.calls[0][1].headers as Record<string, string>;
    const secondHeaders = fetchMock.mock.calls[1][1].headers as Record<string, string>;
    expect(secondHeaders["Idempotency-Key"]).not.toBe(firstHeaders["Idempotency-Key"]);
  });
});
