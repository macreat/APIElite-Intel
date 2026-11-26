/** Same rule as the API: the percentage, rounded down to whole hundreds of pesos. */
export function bonusDiscount(totalCop: number | null, percent: number): number {
  if (!totalCop || totalCop <= 0 || percent <= 0) return 0;
  return Math.min(totalCop, Math.floor((totalCop * percent) / 100 / 100) * 100);
}
