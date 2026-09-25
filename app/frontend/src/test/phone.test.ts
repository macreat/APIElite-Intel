import { describe, expect, it } from "vitest";
import { formatPhoneInput, isValidColombianMobile, maskPhone, normalizePhone } from "../lib/phone";

describe("normalizePhone", () => {
  it("strips spaces, dashes and the +57 prefix", () => {
    expect(normalizePhone("+57 300 123 4567")).toBe("3001234567");
  });

  it("strips a bare 57 country code", () => {
    expect(normalizePhone("573001234567")).toBe("3001234567");
  });

  it("leaves an already-normalized number untouched", () => {
    expect(normalizePhone("3001234567")).toBe("3001234567");
  });
});

describe("isValidColombianMobile", () => {
  it("accepts a normalized number starting with 3 and 10 digits long", () => {
    expect(isValidColombianMobile("+57 300 123 4567")).toBe(true);
  });

  it("rejects a number that does not start with 3", () => {
    expect(isValidColombianMobile("2001234567")).toBe(false);
  });

  it("rejects a number with the wrong length", () => {
    expect(isValidColombianMobile("30012345")).toBe(false);
  });
});

describe("formatPhoneInput", () => {
  it("groups digits into 3-3-4", () => {
    expect(formatPhoneInput("3001234567")).toBe("300 123 4567");
  });

  it("formats a partial number as typed", () => {
    expect(formatPhoneInput("300")).toBe("300");
  });
});

describe("typing key by key", () => {
  // The input re-renders its formatted value after every key, so the prefix
  // must survive being seen one digit at a time.
  function typeInto(keys: string): string {
    return [...keys].reduce((shown, key) => formatPhoneInput(shown + key), "");
  }

  it("keeps a +57 number intact", () => {
    expect(typeInto("+57 300 123 4567")).toBe("300 123 4567");
  });

  it("keeps a bare 57 prefix intact", () => {
    expect(typeInto("573001234567")).toBe("300 123 4567");
  });

  it("types a plain number as usual", () => {
    expect(typeInto("3109876543")).toBe("310 987 6543");
  });
});

describe("maskPhone", () => {
  it("keeps only the last 4 digits visible", () => {
    expect(maskPhone("3001234567")).toBe("******4567");
  });
});
