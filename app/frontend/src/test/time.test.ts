import { describe, expect, it } from "vitest";
import { relativeTime } from "../lib/time";

describe("relativeTime", () => {
  const now = Date.parse("2026-09-25T20:00:00Z");

  it("says when there is no data", () => {
    expect(relativeTime(null, now)).toBe("sin datos");
  });

  it("reads naturally in Spanish", () => {
    expect(relativeTime("2026-09-25T19:59:40Z", now)).toBe("hace instantes");
    expect(relativeTime("2026-09-25T19:59:00Z", now)).toBe("hace 1 minuto");
    expect(relativeTime("2026-09-25T19:45:00Z", now)).toBe("hace 15 minutos");
  });
});
