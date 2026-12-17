import { describe, expect, it } from "vitest";
import { valueAt } from "./slider-drag";

describe("valueAt (the flow's sliders: touch anywhere on the track)", () => {
  // The people slider: 320 wide, 0–150 by 1; the pill is 58, so its middle runs from 29 to 291.
  it("the ends of the pill's path are the slider's ends", () => {
    expect(valueAt(100, 320, 100 + 29, 0, 150, 1)).toBe(0);
    expect(valueAt(100, 320, 100 + 291, 0, 150, 1)).toBe(150);
  });

  it("outside the track it holds at the ends", () => {
    expect(valueAt(100, 320, 0, 0, 150, 1)).toBe(0);
    expect(valueAt(100, 320, 900, 0, 150, 1)).toBe(150);
  });

  it("the middle is the middle value", () => {
    expect(valueAt(0, 320, 160, 0, 150, 1)).toBe(75);
  });

  it("rounds to the slider's step (the budget: £0–£1,000 by £10, in pence)", () => {
    const v = valueAt(0, 400, 29 + 342 * 0.333, 0, 100000, 1000);
    expect(v % 1000).toBe(0);
    expect(v).toBe(33000);
  });
});
