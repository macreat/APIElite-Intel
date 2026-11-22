import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("anonymous analytics", () => {
  let calls: Array<Record<string, unknown>>;

  beforeEach(() => {
    vi.resetModules();
    calls = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        calls.push(JSON.parse(String(init.body)));
        return new Response(null, { status: 204 });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends page views with one in-memory visit id and the referrer only once", async () => {
    const { trackPageview, trackEvent, stopTracking } = await import("../lib/analytics");
    trackPageview("/");
    trackPageview("/recargas");
    trackEvent("cta_recarga_casa", "recargas");
    stopTracking();

    const views = calls.filter((c) => c.type === "pageview");
    expect(views.map((v) => v.path)).toEqual(["/", "/recargas"]);
    expect(new Set(calls.map((c) => c.visit_id)).size).toBe(1);
    expect(String(calls[0].visit_id)).toMatch(/^[0-9a-f]{32}$/);
    expect(views[1].referrer).toBeNull();
    expect(calls.at(-1)).toMatchObject({ type: "event", name: "cta_recarga_casa", label: "recargas" });
  });

  it("never tracks the console", async () => {
    const { trackPageview, stopTracking } = await import("../lib/analytics");
    trackPageview("/admin/resumen");
    stopTracking();
    expect(calls).toHaveLength(0);
  });

  it("stores nothing in the browser", async () => {
    const { trackPageview, stopTracking } = await import("../lib/analytics");
    window.localStorage.clear();
    window.sessionStorage.clear();
    trackPageview("/");
    stopTracking();
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
    expect(document.cookie).toBe("");
  });
});
