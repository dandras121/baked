import { describe, expect, it } from "vitest";
import {
  DONE,
  INTRO_TILES,
  STEP_NAMES,
  stepperItems,
  tileDelay,
  tilesTotalMs,
} from "./steps";

describe("bespoke flow steps", () => {
  it("has seven steps, then Done", () => {
    expect(STEP_NAMES).toHaveLength(7);
    expect(DONE).toBe(8);
  });

  it("shows answers behind, the current step's name, the rest ahead", () => {
    const items = stepperItems(3, ["Wedding", "80 people · 12.06.27"]);
    expect(items.map((i) => i.state)).toEqual([
      "done",
      "done",
      "now",
      "todo",
      "todo",
      "todo",
      "todo",
    ]);
    expect(items[0].text).toBe("Wedding");
    expect(items[1].text).toBe("80 people · 12.06.27");
    expect(items[2].text).toBe("Your idea");
    expect(items[6].text).toBe("Your cake");
  });

  it("falls back to the step's name for a step behind with no answer", () => {
    expect(stepperItems(2, [null])[0]).toEqual({
      n: 1,
      state: "done",
      text: "Occasion",
    });
  });

  it("pops the six pictures in one round under 1 s", () => {
    expect(INTRO_TILES).toHaveLength(6);
    expect(tileDelay(0)).toBe(0);
    expect(tilesTotalMs()).toBeLessThan(1000);
  });

  it("goes down the left side, then up the right side", () => {
    const [a, b, c, d, e, f] = INTRO_TILES;
    expect(a.x < 640 && b.x < 640 && c.x < 640).toBe(true);
    expect(a.y < b.y && b.y < c.y).toBe(true);
    expect(d.x > 640 && e.x > 640 && f.x > 640).toBe(true);
    expect(d.y > e.y && e.y > f.y).toBe(true);
  });
});

describe("occasions", () => {
  it("has the four cards; Something else shows as Just because", async () => {
    const { OCCASIONS } = await import("./steps");
    expect(OCCASIONS.map((o) => o.label)).toEqual([
      "Wedding",
      "Kid’s party",
      "For adults",
      "Something else...",
    ]);
    expect(OCCASIONS[3].answer).toBe("Just because ✦");
  });

  it("colours a party word letter by letter, spaces skipped", async () => {
    const { partyColours, PARTY_COLOURS } = await import("./steps");
    const c = partyColours("Kid’s party");
    expect(c[0]).toBe(PARTY_COLOURS[0]);
    expect(c[3]).toBe(c[2]); // d’ one colour
    expect(c[5]).toBeNull();
    expect(c[6]).toBe(PARTY_COLOURS[4]);
    expect(c[10]).toBe(PARTY_COLOURS[8]);
  });
});

describe("the indicator, back from the summary", () => {
  it("keeps the later answers", () => {
    const items = stepperItems(3, [
      "Wedding",
      "80 people · 12.06.27",
      "Lilac",
      "Vanilla · Lemon curd",
    ]);
    expect(items[3]).toEqual({
      n: 4,
      state: "done",
      text: "Vanilla · Lemon curd",
    });
    expect(items[4]).toEqual({ n: 5, state: "todo", text: "Where & budget" });
  });
});
