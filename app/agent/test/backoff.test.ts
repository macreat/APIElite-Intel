import { describe, expect, it } from "vitest";
import { fullJitterDelay, MAX_BACKOFF_MS, MIN_BACKOFF_MS, nextBackoffMs } from "../src/connection.js";

describe("nextBackoffMs", () => {
  it("starts at 1 s and doubles until it caps at 30 s", () => {
    let value = MIN_BACKOFF_MS;
    expect(value).toBe(1000);

    const seen = [value];
    for (let i = 0; i < 10; i++) {
      value = nextBackoffMs(value, MAX_BACKOFF_MS);
      seen.push(value);
      expect(value).toBeLessThanOrEqual(MAX_BACKOFF_MS);
    }

    expect(seen).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000, 30000, 30000, 30000]);
  });

  it("never exceeds the configured max", () => {
    expect(nextBackoffMs(29000, 30000)).toBe(30000);
    expect(nextBackoffMs(30000, 30000)).toBe(30000);
  });
});

describe("fullJitterDelay", () => {
  it("returns a value within [0, base) for real randomness", () => {
    const base = 8000;
    for (let i = 0; i < 100; i++) {
      const delay = fullJitterDelay(base);
      expect(delay).toBeGreaterThanOrEqual(0);
      expect(delay).toBeLessThan(base);
    }
  });

  it("is deterministic when given an injected random source", () => {
    expect(fullJitterDelay(1000, () => 0)).toBe(0);
    expect(fullJitterDelay(1000, () => 0.999)).toBe(999);
    expect(fullJitterDelay(30000, () => 0.5)).toBe(15000);
  });
});
