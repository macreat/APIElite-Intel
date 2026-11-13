/** Pure geometry and selection helpers shared by the home scenes (unit tested). */

const SQRT3 = Math.sqrt(3);

export type Point = readonly [number, number];

/** Vertices of a pointy-top hexagon (first vertex straight up), the logo's geometry. */
export function hexPoints(cx: number, cy: number, r: number): Point[] {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI) / 3;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)] as const;
  });
}

/** SVG path of a pointy-top hexagon, coordinates rounded to two decimals. */
export function hexPath(cx: number, cy: number, r: number): string {
  const round = (value: number) => Math.round(value * 100) / 100;
  return (
    hexPoints(cx, cy, r)
      .map(([x, y], i) => `${i === 0 ? "M" : "L"}${round(x)} ${round(y)}`)
      .join(" ") + " Z"
  );
}

export interface HoneycombCell {
  cx: number;
  cy: number;
  /** Hexagon distance from the center cell: 0 for the center, 1 for its six neighbours, and so on. */
  ring: number;
}

/** Pointy-top honeycomb of cell radius `size`, centered on the origin, `rings` rings around the center cell. */
export function honeycomb(rings: number, size: number): HoneycombCell[] {
  const cells: HoneycombCell[] = [];
  for (let q = -rings; q <= rings; q += 1) {
    for (let r = -rings; r <= rings; r += 1) {
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
      if (ring > rings) continue;
      cells.push({ cx: size * SQRT3 * (q + r / 2), cy: size * 1.5 * r, ring });
    }
  }
  return cells.sort((a, b) => a.ring - b.ring);
}

/** The operator a pinned scroll position selects: the progress range is split evenly and snapped. */
export function indexFromProgress(progress: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.floor(progress * count)));
}

/** Scroll position (page pixels) in the middle of an item's slice of a pinned range. */
export function scrollPositionForIndex(index: number, count: number, start: number, end: number): number {
  if (count <= 0) return start;
  return start + ((index + 0.5) / count) * (end - start);
}

/** Point on a quadratic bezier at t (0..1), used by the add-to-cart flight. */
export function quadraticPoint(from: Point, control: Point, to: Point, t: number): Point {
  const u = 1 - t;
  return [
    u * u * from[0] + 2 * u * t * control[0] + t * t * to[0],
    u * u * from[1] + 2 * u * t * control[1] + t * t * to[1],
  ];
}
