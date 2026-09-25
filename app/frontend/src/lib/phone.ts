/**
 * Colombian mobile numbers: exactly 10 digits, starting with 3, after
 * stripping spaces, dashes and an optional +57 / 57 prefix (RF-REC-02).
 */

export function stripPhoneNoise(input: string): string {
  return input.replace(/[\s-]/g, "");
}

export function normalizePhone(input: string): string {
  let value = stripPhoneNoise(input);
  if (value.startsWith("+57")) value = value.slice(3);
  else if (value.startsWith("57") && value.length === 12) value = value.slice(2);
  return value;
}

export function isValidColombianMobile(input: string): boolean {
  const normalized = normalizePhone(input);
  return /^3\d{9}$/.test(normalized);
}

/** Live formatting while typing: "300 123 4567". Digits only, max 10. */
export function formatPhoneInput(input: string): string {
  const digits = normalizePhone(input).replace(/\D/g, "").slice(0, 10);
  const parts = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 10)].filter(Boolean);
  return parts.join(" ");
}

/** Mask all but the last 4 digits, e.g. "******4567". */
export function maskPhone(phone: string): string {
  const digits = normalizePhone(phone);
  if (digits.length <= 4) return digits;
  return "*".repeat(digits.length - 4) + digits.slice(-4);
}
