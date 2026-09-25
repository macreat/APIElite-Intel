import { describe, expect, it } from "vitest";
import { validatePageRange } from "../lib/pageRange";

describe("validatePageRange", () => {
  it("treats an empty range as every page", () => {
    expect(validatePageRange("", 12)).toEqual({ valid: true, printedPages: 12 });
  });

  it("counts pages across multiple comma-separated tokens without double counting overlaps", () => {
    const result = validatePageRange("1-3,5", 12);
    expect(result.valid).toBe(true);
    expect(result.printedPages).toBe(4);
  });

  it("rejects a range that exceeds the document's page count", () => {
    const result = validatePageRange("1-20", 12);
    expect(result.valid).toBe(false);
  });

  it("rejects an inverted range", () => {
    const result = validatePageRange("5-2", 12);
    expect(result.valid).toBe(false);
  });

  it("rejects malformed tokens", () => {
    const result = validatePageRange("a-b", 12);
    expect(result.valid).toBe(false);
  });

  it("rejects a page below 1", () => {
    const result = validatePageRange("0-2", 12);
    expect(result.valid).toBe(false);
  });
});
