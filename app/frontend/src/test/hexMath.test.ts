import { describe, expect, it } from "vitest";
import { hexPath, hexPoints, honeycomb, indexFromProgress, quadraticPoint, scrollPositionForIndex } from "../experience/hexMath";

describe("hexMath", () => {
  it("builds a pointy-top hexagon with the first vertex straight up", () => {
    const points = hexPoints(10, 20, 4);
    expect(points).toHaveLength(6);
    expect(points[0][0]).toBeCloseTo(10);
    expect(points[0][1]).toBeCloseTo(16);
    expect(points[3][1]).toBeCloseTo(24);
    expect(hexPath(0, 0, 1).startsWith("M0 -1 L0.87 -0.5")).toBe(true);
  });

  it("builds a honeycomb with 1, 7, 19 and 37 cells for 0 to 3 rings", () => {
    expect(honeycomb(0, 10)).toHaveLength(1);
    expect(honeycomb(1, 10)).toHaveLength(7);
    expect(honeycomb(2, 10)).toHaveLength(19);
    expect(honeycomb(3, 10)).toHaveLength(37);
  });

  it("orders honeycomb cells from the center outwards and keeps neighbours one cell apart", () => {
    const cells = honeycomb(3, 10);
    expect(cells[0]).toMatchObject({ cx: 0, cy: 0, ring: 0 });
    expect(cells.map((c) => c.ring)).toEqual([...cells.map((c) => c.ring)].sort((a, b) => a - b));
    const ringOne = cells.filter((c) => c.ring === 1);
    for (const cell of ringOne) expect(Math.hypot(cell.cx, cell.cy)).toBeCloseTo(10 * Math.sqrt(3));
  });

  it("snaps scroll progress to an operator and clamps the ends", () => {
    expect(indexFromProgress(0, 4)).toBe(0);
    expect(indexFromProgress(0.26, 4)).toBe(1);
    expect(indexFromProgress(0.99, 4)).toBe(3);
    expect(indexFromProgress(1, 4)).toBe(3);
    expect(indexFromProgress(-0.2, 4)).toBe(0);
    expect(indexFromProgress(0.5, 0)).toBe(0);
  });

  it("maps an index back to the middle of its slice", () => {
    expect(scrollPositionForIndex(0, 4, 1000, 1800)).toBe(1100);
    expect(scrollPositionForIndex(3, 4, 1000, 1800)).toBe(1700);
    for (let i = 0; i < 4; i += 1) {
      const progress = (scrollPositionForIndex(i, 4, 1000, 1800) - 1000) / 800;
      expect(indexFromProgress(progress, 4)).toBe(i);
    }
  });

  it("evaluates a quadratic bezier at its ends and middle", () => {
    expect(quadraticPoint([0, 0], [50, 100], [100, 0], 0)).toEqual([0, 0]);
    expect(quadraticPoint([0, 0], [50, 100], [100, 0], 1)).toEqual([100, 0]);
    expect(quadraticPoint([0, 0], [50, 100], [100, 0], 0.5)).toEqual([50, 50]);
  });
});
