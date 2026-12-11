import { describe, expect, it } from "vitest";
import { fitAxis } from "./interactions";

// Hover growth stays on the screen (Bohoka 2026-12-11): fitAxis(need, room on the low side, room on the high side).
describe("fitAxis", () => {
  it("room on both sides: all of the growth, from the middle", () => {
    expect(fitAxis(20, 50, 50)).toEqual({ share: 1, at: 0.5 });
  });
  it("no room on the left: all of it, growing to the right only", () => {
    expect(fitAxis(20, 0, 50)).toEqual({ share: 1, at: 0 });
  });
  it("a little room on the right: shifted so the right side gets only that", () => {
    const f = fitAxis(20, 50, 4);
    expect(f.share).toBe(1);
    expect(20 * (1 - f.at)).toBeCloseTo(4);
  });
  it("too little room in total: less growth, split by the room", () => {
    const f = fitAxis(20, 3, 7);
    expect(f.share).toBeCloseTo(0.5);
    expect(f.at).toBeCloseTo(0.3);
  });
  it("no room at all: no growth", () => {
    expect(fitAxis(20, 0, 0)).toEqual({ share: 0, at: 0.5 });
  });
  it("unlimited room (not clipped vertically)", () => {
    expect(fitAxis(20, Infinity, Infinity)).toEqual({ share: 1, at: 0.5 });
  });
});
