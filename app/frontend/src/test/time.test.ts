import { describe, expect, it } from "vitest";
import { formatAge, relativeTime } from "../lib/time";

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

describe("formatAge", () => {
  it("uses the largest whole unit", () => {
    expect(formatAge(8)).toBe("8 min");
    expect(formatAge(185)).toBe("3 h");
    expect(formatAge(5721)).toBe("3 d");
  });
});
