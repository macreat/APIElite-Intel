import { describe, expect, it } from "vitest";
import { formatCOP } from "../lib/money";

describe("formatCOP", () => {
  it("formats thousands with a dot and no decimals", () => {
    expect(formatCOP(15000)).toBe("$15.000");
  });

  it("formats small amounts without grouping", () => {
    expect(formatCOP(300)).toBe("$300");
  });

  it("rounds fractional COP amounts", () => {
    expect(formatCOP(1999.6)).toBe("$2.000");
  });

  it("formats zero", () => {
    expect(formatCOP(0)).toBe("$0");
  });

  it("formats large amounts with multiple grouping separators", () => {
    expect(formatCOP(1250000)).toBe("$1.250.000");
  });
});
