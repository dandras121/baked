import { describe, expect, it } from "vitest";
import {
  bend,
  bezier,
  CARD_TO_PAGE_MS,
  cover,
  estimatePicture,
  sameBox,
  straightPath,
  type Pose,
} from "./card-to-page";

const card: Pose = {
  left: 449,
  top: 12,
  width: 341,
  height: 341,
  fx: 0.5,
  fy: 0.5,
  radii: [27, 27, 0, 0],
};
const page: Pose = {
  left: 87,
  top: 253,
  width: 447,
  height: 600,
  fx: 0.5,
  fy: 0.3,
  radii: [15, 15, 15, 15],
};
const close = (a: Pose, b: Pose, digits = 3) => {
  for (const k of ["left", "top", "width", "height", "fx", "fy"] as const)
    expect(a[k]).toBeCloseTo(b[k], digits);
  a.radii.forEach((r, i) => expect(r).toBeCloseTo(b.radii[i], digits));
};

describe("card to page: the way (Bohoka 2026-12-14: fluid, no break, no jump)", () => {
  it("lasts under a second (ANIMATIONS §1.1)", () => {
    expect(CARD_TO_PAGE_MS).toBeLessThan(1000);
  });

  it("starts exactly on the card and ends exactly on the page picture", () => {
    const way = straightPath(card, page, CARD_TO_PAGE_MS);
    close(way.at(0), card);
    close(way.at(CARD_TO_PAGE_MS), page);
    close(way.at(CARD_TO_PAGE_MS + 500), page); // and stays
  });

  it("moves at once and settles softly: never backwards, slow at both ends", () => {
    const e = bezier(0.32, 0.12, 0.08, 1);
    let last = 0;
    for (let x = 0; x <= 1.0001; x += 0.01) {
      const y = e(x);
      expect(y).toBeGreaterThanOrEqual(last - 1e-9);
      last = y;
    }
    expect(e(0.05)).toBeGreaterThan(0); // already on its way
    expect(1 - e(0.95)).toBeLessThan(0.01); // nearly there, gently
  });

  it("bends onto a new goal without a break: same place and same speed at the bend, then at rest on the goal", () => {
    const way = straightPath(card, page, CARD_TO_PAGE_MS);
    const goal: Pose = {
      ...page,
      left: 120,
      top: 300,
      width: 470,
      height: 630,
    };
    for (const t1 of [40, 160, 480]) {
      const bent = bend(way, t1, goal, Math.max(CARD_TO_PAGE_MS, t1 + 360));
      close(bent.at(t1), way.at(t1));
      // The speed just after the bend is the speed just before it.
      for (const k of ["left", "top", "width", "height"] as const) {
        const before = (way.at(t1)[k] - way.at(t1 - 2)[k]) / 2;
        const after = (bent.at(t1 + 2)[k] - bent.at(t1)[k]) / 2;
        expect(after).toBeCloseTo(before, 0);
      }
      close(bent.at(bent.end), goal);
      // At rest when it arrives.
      expect(
        bent.at(bent.end)[`left`] - bent.at(bent.end - 1).left,
      ).toBeCloseTo(0, 1);
    }
  });

  it("a goal it is already heading for is the same box (no bend)", () => {
    const way = straightPath(card, page, CARD_TO_PAGE_MS);
    expect(sameBox(way.at(way.end), page)).toBe(true);
    expect(sameBox(way.at(way.end), { ...page, top: page.top + 1 })).toBe(
      false,
    );
  });
});

describe("cover: the photo is placed as object-fit: cover and object-position place it", () => {
  it("a square photo in a portrait box fills the height and is cut at the sides by the focal point", () => {
    const box = { left: 10, top: 20, width: 300, height: 400 };
    const c = cover(box, 1, 0.5, 0.5);
    expect(c).toEqual({ left: -40, top: 20, width: 400, height: 400 });
    expect(cover(box, 1, 0, 0.5).left).toBe(10);
    expect(cover(box, 1, 1, 0.5).left).toBe(-90);
  });
  it("never stretched: one shape always", () => {
    for (const aspect of [0.6, 1, 1.5])
      for (const box of [card, page]) {
        const c = cover(box, aspect, 0.3, 0.7);
        expect(c.width / c.height).toBeCloseTo(aspect, 6);
        expect(c.width).toBeGreaterThanOrEqual(box.width - 1e-9);
        expect(c.height).toBeGreaterThanOrEqual(box.height - 1e-9);
      }
  });
});

describe("estimatePicture: where the cake page's picture will be before the page is in", () => {
  it("is exact at the measured screens", () => {
    expect(estimatePicture(1280, 800)).toEqual({
      left: 30,
      top: 141,
      width: 560,
      height: 560,
    });
    const phone = estimatePicture(402, 874);
    expect(phone.width).toBeCloseTo(384, 6);
    expect(phone.left).toBeCloseTo(9, 6);
  });
  it("stays on the screen and keeps the picture's shape at other sizes", () => {
    for (const [vw, vh] of [
      [375, 667],
      [430, 932],
      [834, 1194],
      [1112, 834],
      [1366, 1024],
      [2560, 1440],
    ]) {
      const b = estimatePicture(vw, vh);
      expect(b.left).toBeGreaterThanOrEqual(0);
      expect(b.left + b.width).toBeLessThanOrEqual(vw);
      expect(b.top).toBeGreaterThan(60);
      // The phone's drawn 384 × 471; square on the tablet and desktop (Bohoka 2026-12-16).
      if (vw < 768) {
        expect(b.width / b.height).toBeGreaterThan(0.7);
        expect(b.width / b.height).toBeLessThan(0.85);
      } else expect(b.width / b.height).toBeCloseTo(1, 6);
    }
  });
});
