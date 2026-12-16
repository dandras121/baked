import { describe, expect, it } from "vitest";
import { glideMs, targetScroll } from "./reveal-problem";

// Bohoka 2026-12-16: a press that cannot go on glides the page to the first problem.
const view = { top: 101, bottom: 776, scrollY: 1000, maxScroll: 5000 }; // 1280 × 800: header 77 + 24, 24 above the bottom

describe("revealProblem: where the page goes", () => {
  it("already in full view: no scroll, only the focus", () => {
    expect(targetScroll({ top: 200, bottom: 400 }, view)).toBeNull();
  });

  it("above the view: the problem comes to the middle of the space under the header", () => {
    const to = targetScroll({ top: -600, bottom: -400 }, view)!;
    // After the scroll its top is at 101 + (675 - 200) / 2 = 338.5.
    expect(Math.abs(-600 - (to - view.scrollY) - 338.5)).toBeLessThanOrEqual(
      0.5,
    );
  });

  it("below the view, too: the middle", () => {
    const to = targetScroll({ top: 1200, bottom: 1300 }, view)!;
    expect(
      Math.abs(1200 - (to - view.scrollY) - (101 + (675 - 100) / 2)),
    ).toBeLessThanOrEqual(0.5);
  });

  it("taller than the view: from its top, under the header", () => {
    const v = { ...view, scrollY: 3000 };
    const to = targetScroll({ top: -2000, bottom: -1000 }, v)!;
    expect(-2000 - (to - v.scrollY)).toBe(101);
  });

  it("never past the top or the end of the page", () => {
    expect(targetScroll({ top: -5000, bottom: -4900 }, view)).toBe(0);
    expect(
      targetScroll({ top: 9000, bottom: 9100 }, { ...view, maxScroll: 3000 }),
    ).toBe(3000);
  });

  it("the glide lasts about half a second, up to 0.9 s, never 1 s (ANIMATIONS §1)", () => {
    expect(glideMs(0)).toBe(450);
    expect(glideMs(600)).toBe(510);
    expect(glideMs(-1000)).toBe(650);
    expect(glideMs(20000)).toBe(900);
  });
});
