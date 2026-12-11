import { describe, expect, it } from "vitest";
import { cardStart } from "./card-to-page";

const nums = (s: string) => s.match(/-?[\d.]+/g)!.map(Number);

describe("cardStart: the copy of the cake page picture starts exactly over the card picture", () => {
  const cases = [
    // A square card picture into a portrait page picture (desktop 384 × 516, phone 384 × 471).
    { card: { left: 449, top: 12, width: 341, height: 341 }, w: 400, h: 537 },
    { card: { left: 0, top: 300, width: 201, height: 201 }, w: 384, h: 471 },
    // A wide card picture (8:5) into a portrait page picture.
    { card: { left: 40, top: 100, width: 355, height: 221 }, w: 410, h: 549 },
  ];
  for (const { card, w, h } of cases)
    it(`${card.width} × ${card.height} → ${w} × ${h}`, () => {
      const start = cardStart(card, w, h, [24, 24, 0, 0]);
      const [tx, ty, s] = nums(start.transform);
      const [iy, ix] = nums(start.clipPath);
      // The visible part (inside the crop) lands on the card picture, edge to edge.
      expect(tx + s * ix).toBeCloseTo(card.left, 1);
      expect(ty + s * iy).toBeCloseTo(card.top, 1);
      expect(s * (w - 2 * ix)).toBeCloseTo(card.width, 1);
      expect(s * (h - 2 * iy)).toBeCloseTo(card.height, 1);
      // Never stretched: one scale for both sides, and the crop never negative.
      expect(ix).toBeGreaterThanOrEqual(0);
      expect(iy).toBeGreaterThanOrEqual(0);
    });

  it("keeps the card's corners: the radii are divided by the scale, so they look the same on screen", () => {
    const start = cardStart(
      { left: 0, top: 0, width: 200, height: 200 },
      400,
      500,
      [24, 24, 0, 0],
    );
    expect(start.clipPath).toMatch(
      /round 48\.00px 48\.00px 0\.00px 0\.00px\)$/,
    );
  });
});
