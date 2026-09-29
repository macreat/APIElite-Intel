import { describe, expect, it } from "vitest";
import { TRACKING_CODE_PATTERN, normalizeTrackingCode } from "../lib/navigation";

describe("tracking code from the home box", () => {
  it("accepts a code typed in lowercase or with spaces", () => {
    expect(normalizeTrackingCode(" k7m4 qx ")).toBe("K7M4QX");
    expect(TRACKING_CODE_PATTERN.test(normalizeTrackingCode("k7m4qx"))).toBe(true);
  });

  it("rejects ambiguous characters and wrong lengths", () => {
    expect(TRACKING_CODE_PATTERN.test("K7M4Q0")).toBe(false);
    expect(TRACKING_CODE_PATTERN.test("K7M4Q")).toBe(false);
  });
});
