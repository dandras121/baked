import { describe, expect, it } from "vitest";
import {
  budgetLine,
  deliveryLine,
  districtIn,
  placeCheck,
  whereAnswer,
  whereAnswered,
} from "./where-answers";

const DISTRICTS = "EH1–EH42, EH47–EH55";

describe("where and how much", () => {
  it("finds the postcode district in what was typed", () => {
    expect(districtIn("Hopetoun House, EH30 9SL")).toBe("EH30");
    expect(districtIn("eh52 6sz")).toBe("EH52");
    expect(districtIn("just EH3")).toBe("EH3");
    expect(districtIn("Winchburgh")).toBeNull();
    expect(districtIn("The Old Mill")).toBeNull();
  });

  it("says inside or outside the delivery districts from Settings, never blocking", () => {
    expect(placeCheck("Hopetoun House, EH30 9SL", DISTRICTS, 0)).toEqual({
      district: "EH30",
      inside: true,
      line: "EH30 — inside my free delivery area",
    });
    expect(placeCheck("Glasgow G1 1AA", DISTRICTS, 0)?.line).toBe(
      "G1 — outside my delivery area",
    );
    expect(placeCheck("EH45", DISTRICTS, 500)?.line).toBe(
      "EH45 — outside my delivery area",
    );
    expect(placeCheck("Linlithgow", DISTRICTS, 0)).toBeNull();
    expect(deliveryLine("Edinburgh & the Lothians", 0)).toBe(
      "free delivery around Edinburgh & the Lothians",
    );
  });

  it("is answered by collection, or by bringing it with a place; the budget may stay open", () => {
    expect(whereAnswered({ handover: null, place: "", budget: 25000 })).toBe(
      false,
    );
    expect(whereAnswered({ handover: "bring", place: " ", budget: null })).toBe(
      false,
    );
    expect(
      whereAnswered({ handover: "bring", place: "Leith", budget: null }),
    ).toBe(true);
    expect(
      whereAnswered({ handover: "collect", place: "", budget: null }),
    ).toBe(true);
  });

  it("turns playful under the bespoke minimum, and shows the answer on the indicator", () => {
    expect(budgetLine(null, 16000)).toBe(
      "just a guide — I’ll tell you honestly what’s possible",
    );
    expect(budgetLine(15000, 16000)).toMatch(/^ooh, a cosy budget!.*£160/);
    expect(budgetLine(16000, 16000)).toMatch(/^just a guide/);
    expect(
      whereAnswer({
        handover: "bring",
        place: "Hopetoun House, EH30 9SL",
        budget: 25000,
      }),
    ).toBe("To EH30 · £250");
    expect(whereAnswer({ handover: "collect", place: "", budget: null })).toBe(
      "Collect",
    );
    expect(
      whereAnswer({
        handover: "bring",
        place: "The Balmoral Hotel ballroom",
        budget: 100000,
      }),
    ).toBe("To The Balmoral Ho… · £1,000");
  });
});
