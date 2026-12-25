import { describe, expect, it } from "vitest";
import { GROW, liftTarget, type Place, springStep } from "./lift";

const box = { left: 100, top: 600, width: 400, height: 200 };

describe("liftTarget (Bohoka 2026-12-25)", () => {
  it("with no on-screen keyboard: the middle of the free screen, as large as there is room for (up to 1.4 ×)", () => {
    const p = liftTarget(box, { width: 1024, height: 1366, top: 80 });
    expect(p.s).toBe(GROW);
    expect(box.left + box.width / 2 + p.x).toBe(512);
    expect(box.top + box.height / 2 + p.y).toBeCloseTo((96 + 1350) / 2);
  });

  it("an on-screen keyboard up: the whole box shows above it, smaller if it must", () => {
    const seen = { top: 0, height: 300 };
    const p = liftTarget(box, { width: 402, height: 874, top: 60, seen });
    const h = box.height * p.s;
    const mid = box.top + box.height / 2 + p.y;
    expect(mid - h / 2).toBeGreaterThanOrEqual(76 - 0.01);
    expect(mid + h / 2).toBeLessThanOrEqual(284 + 0.01);
    expect(p.s).toBeLessThan(1);
  });

  it("the visible part moved down (iOS pans it for the keyboard): the box goes with it", () => {
    const seen = { top: 200, height: 500 };
    const p = liftTarget(box, { width: 1024, height: 1366, top: 80, seen });
    const mid = box.top + box.height / 2 + p.y;
    expect(mid).toBeCloseTo((216 + 684) / 2);
  });

  it("on a phone the keyboard's room is kept before it comes", () => {
    const kept = liftTarget(box, {
      width: 402,
      height: 874,
      top: 60,
      reserve: true,
    });
    const free = liftTarget(box, { width: 402, height: 874, top: 60 });
    expect(box.top + box.height / 2 + kept.y).toBeLessThan(
      box.top + box.height / 2 + free.y,
    );
  });
});

describe("the lift's spring", () => {
  it("gets there in under 1 s without going past (no wobble), and takes up a new target from where it is", () => {
    const at: Place = { x: 0, y: 0, s: 1 };
    const v: Place = { x: 0, y: 0, s: 0 };
    const to: Place = { x: 0, y: -300, s: 1.4 };
    let low = 0;
    for (let t = 0; t < 0.9; t += 1 / 60) {
      springStep(at, v, to, 1 / 60);
      low = Math.min(low, at.y);
    }
    expect(Math.abs(at.y - to.y)).toBeLessThan(1);
    expect(low).toBeGreaterThan(-300 - 6);
    // a new target half way: no jump in place
    const at2: Place = { x: 0, y: 0, s: 1 };
    const v2: Place = { x: 0, y: 0, s: 0 };
    for (let i = 0; i < 10; i++) springStep(at2, v2, to, 1 / 60);
    const before = at2.y;
    springStep(at2, v2, { x: 0, y: -100, s: 1 }, 1 / 60);
    expect(Math.abs(at2.y - before)).toBeLessThan(30);
  });
});
