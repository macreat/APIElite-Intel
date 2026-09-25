/**
 * There are no product photos: catalog tiles are typographic, coloured from
 * the four process inks (never yellow as a background for legibility of
 * white text, so yellow gets a key-coloured text treatment instead).
 */
const INK_CYCLE = ["#0093D0", "#CF0A6E", "#23264A", "#FFC400"] as const;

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
