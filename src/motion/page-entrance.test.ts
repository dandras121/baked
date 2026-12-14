import { describe, expect, it } from "vitest";
import { HOLD_FRAMES, HOLD_MS, heldLongEnough } from "./page-change";
import {
  ENTRANCE_MS,
  entranceKeyframes,
  entranceRuns,
  firstBounce,
} from "./page-entrance";

const y = (k: Keyframe) =>
  k.transform === "none"
    ? 0
    : Number(/translateY\((-?\d+)px\)/.exec(String(k.transform))?.[1]);

describe("page entrance (Bohoka 2026-12-13)", () => {
  it("finishes under 1000 ms (A§1.1)", () => {
    expect(ENTRANCE_MS).toBeLessThan(1000);
  });

  it("starts with the content's top at the bottom of the screen and ends in place", () => {
    const k = entranceKeyframes(722);
    expect(y(k[0])).toBe(722);
    expect(k[0].offset).toBe(0);
    expect(k.at(-1)).toEqual({ offset: 1, transform: "none" });
  });

  it("transform only (A§1.3)", () => {
    for (const k of entranceKeyframes(600))
      for (const key of Object.keys(k))
        expect(["offset", "transform", "easing"]).toContain(key);
  });

  it("bounces off the header three times, each smaller, never above it", () => {
    const k = entranceKeyframes(722).map(y);
    const peaks = k.slice(2).filter((_, i) => i % 2 === 0);
    expect(peaks).toEqual([48, 17, 6]);
    expect(Math.min(...k)).toBe(0);
    // Between the peaks it touches the header again.
    expect(k.slice(1).filter((_, i) => i % 2 === 0)).toEqual([0, 0, 0, 0]);
  });

  it("the first bounce is 7 % of the way, at most 48 px", () => {
    expect(firstBounce(300)).toBe(21);
    expect(firstBounce(2000)).toBe(48);
  });

  it("offsets only grow", () => {
    const o = entranceKeyframes(500).map((k) => k.offset as number);
    expect([...o].sort((a, b) => a - b)).toEqual(o);
  });

  const base = {
    from: "/cakes",
    to: "/about",
    reduced: false,
    handled: false,
    history: false,
  };
  it("runs on a new page", () => {
    expect(entranceRuns(base)).toBe(true);
  });
  it("not on the first load, the same page, reduced motion, back / forward, the menu or a cake card", () => {
    expect(entranceRuns({ ...base, from: null })).toBe(false);
    expect(entranceRuns({ ...base, to: "/cakes" })).toBe(false);
    expect(entranceRuns({ ...base, reduced: true })).toBe(false);
    expect(entranceRuns({ ...base, history: true })).toBe(false);
    expect(entranceRuns({ ...base, handled: true })).toBe(false);
  });
  it("not between checkout steps (ANIM-18), but into the checkout from elsewhere", () => {
    expect(
      entranceRuns({ ...base, from: "/order/when", to: "/order/details" }),
    ).toBe(false);
    expect(
      entranceRuns({ ...base, from: "/order/details", to: "/order/pay" }),
    ).toBe(false);
    expect(
      entranceRuns({ ...base, from: "/cakes/the-lothian", to: "/order/when" }),
    ).toBe(true);
  });

  // Safari shows what it has to draw anew blank for a frame or more (Bohoka's iPad video 2026-12-14): the old page's
  // copy is held on screen till it is surely drawn before the page goes to its top under it (page-change.ts).
  it("a page change from a link is held 150 ms and 8 frames, both", () => {
    expect(HOLD_MS).toBe(150);
    expect(HOLD_FRAMES).toBe(8);
    expect(heldLongEnough(150, 8)).toBe(true);
    expect(heldLongEnough(400, 30)).toBe(true);
    // Fast frames (a 120 Hz screen) are not enough by themselves; nor is the time with few frames (a busy page).
    expect(heldLongEnough(70, 8)).toBe(false);
    expect(heldLongEnough(149, 20)).toBe(false);
    expect(heldLongEnough(300, 7)).toBe(false);
  });
});
