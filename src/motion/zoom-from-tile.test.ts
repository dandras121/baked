import { describe, expect, it } from "vitest";
import { coverStart, focusOf, tileStart } from "./zoom-from-tile";

// The lightbox photo starts as exactly what the tile shows (zoom-from-tile.ts): its visible part, after the
// transform (origin top left), lies on the tile's square.
function visible(start: ReturnType<typeof tileStart>, size: number) {
  const [tx, ty, s] = start.transform.match(/-?[\d.]+/g)!.map(Number);
  const [top, right, bottom, left] = start.clipPath
    .match(/[\d.]+/g)!
    .map(Number);
  return {
    left: tx + s * left,
    top: ty + s * top,
    width: s * (size - left - right),
    height: s * (size - top - bottom),
  };
}

const tile = { left: 206, top: 380, width: 172, height: 172 };
const photo = { left: 16, top: 262 };

describe("tileStart: the lightbox photo starts on the tile, cropped as the tile shows it", () => {
  it("a square photo: the whole photo scaled onto the tile, no crop", () => {
    const start = tileStart(tile, photo, 370, null, [0.5, 0.5], [0, 0, 0, 0]);
    expect(start.clipPath).toMatch(/^inset\(0\.00px 0\.00px 0\.00px 0\.00px/);
    const v = visible(start, 370);
    expect(v.left + photo.left).toBeCloseTo(tile.left, 1);
    expect(v.top + photo.top).toBeCloseTo(tile.top, 1);
    expect(v.width).toBeCloseTo(172, 1);
  });

  it("a wide photo: the tile's square at its focal point, inside the whole photo the lightbox shows", () => {
    const start = tileStart(
      tile,
      photo,
      400,
      { width: 2000, height: 1000 },
      [0.25, 0.5],
      [12, 12, 12, 12],
    );
    // The lightbox shows it 400 × 200; the tile the 200 × 200 square a quarter of the way along.
    expect(start.clipPath).toMatch(
      /^inset\(100\.00px 150\.00px 100\.00px 50\.00px round/,
    );
    const v = visible(start, 400);
    expect(v.left + photo.left).toBeCloseTo(tile.left, 1);
    expect(v.top + photo.top).toBeCloseTo(tile.top, 1);
    expect(v.width).toBeCloseTo(172, 1);
    expect(v.height).toBeCloseTo(172, 1);
    // The tile's corners, in the photo's own (unscaled) measure.
    expect(start.clipPath).toMatch(/round 13\.95px/);
  });

  it("a tall photo crops top and bottom at the focal point", () => {
    const start = tileStart(
      tile,
      photo,
      400,
      { width: 1000, height: 2000 },
      [0.5, 1],
      [0, 0, 0, 0],
    );
    expect(start.clipPath).toMatch(
      /^inset\(200\.00px 100\.00px 0\.00px 100\.00px/,
    );
  });

  it("reads the focal point from object-position", () => {
    expect(focusOf("40% 30%")).toEqual([0.4, 0.3]);
    expect(focusOf(undefined)).toEqual([0.5, 0.5]);
    expect(focusOf("")).toEqual([0.5, 0.5]);
  });
});

describe("coverStart: a square photo that fills its square starts as the page's frame shows it", () => {
  it("a square frame: the whole square, scaled onto it", () => {
    const frame = { left: 40, top: 120, width: 560, height: 560 };
    const start = coverStart(
      frame,
      { left: 280, top: 40 },
      723,
      [0.5, 0.5],
      [0, 0, 0, 0],
    );
    const v = visible(start, 723);
    expect(v.left).toBeCloseTo(40 - 280, 1); // relative to the photo box
    expect(v.top).toBeCloseTo(120 - 40, 1);
    expect(v.width).toBeCloseTo(560, 1);
    expect(v.height).toBeCloseTo(560, 1);
  });
  it("a phone's tall frame: the square covers it, its sides cropped by the focal point", () => {
    const frame = { left: 16, top: 90, width: 370, height: 497 };
    const start = coverStart(
      frame,
      { left: 16, top: 260 },
      370,
      [0.3, 0.5],
      [24, 24, 24, 24],
    );
    const v = visible(start, 370);
    expect(v.left).toBeCloseTo(0, 1);
    expect(v.top).toBeCloseTo(90 - 260, 1);
    expect(v.width).toBeCloseTo(370, 1);
    expect(v.height).toBeCloseTo(497, 1);
    const [, right, , left] = start.clipPath.match(/[\d.]+/g)!.map(Number);
    expect(left / (left + right)).toBeCloseTo(0.3, 2);
  });
});
