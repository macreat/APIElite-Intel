/**
 * Colombian peso amounts are always integers (no decimal cents) and are
 * formatted with a dot as the thousands separator, e.g. `$15.000`.
 */
const formatter = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

export function formatCOP(amountCop: number): string {
  if (!Number.isFinite(amountCop)) return "$0";
  // Intl gives "COP 15.000" style separators in Node/browsers but the currency
  // symbol rendering differs across environments; build the peso sign manually
  // for a stable, testable result.
  const rounded = Math.round(amountCop);
  const digits = new Intl.NumberFormat("es-CO", {
    maximumFractionDigits: 0,
  }).format(Math.abs(rounded));
  const sign = rounded < 0 ? "-" : "";
  return `${sign}$${digits}`;
}

export { formatter as copFormatter };
