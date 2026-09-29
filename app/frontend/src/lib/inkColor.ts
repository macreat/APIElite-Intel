/**
 * There are no product photos: catalog tiles are typographic, tinted per
 * category from Elite Intel's accent family (mint, cyan, slate), so the grid
 * stays on-brand and no category borrows a status color (amber, rose).
 */
const INK_CYCLE = ["#2dd4bf", "#22d3ee", "#94a3b8", "#5eead4", "#06b6d4", "#cbd5e1"] as const;

function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

/** Same category, same ink. Accepts the numeric ids the API returns. */
export function inkColorFor(seed: string | number): string {
  return INK_CYCLE[hashString(String(seed)) % INK_CYCLE.length];
}

export function initialsFor(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
