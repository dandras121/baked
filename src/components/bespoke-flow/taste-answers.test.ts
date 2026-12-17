import { describe, expect, it } from "vitest";
import {
  avoidNeedsConsent,
  avoidWords,
  EMPTY_TASTE,
  flavourWords,
  kitchenLine,
  nextTasteBlank,
  tasteAnswer,
  toggleAvoid,
} from "./taste-answers";

describe("the taste step", () => {
  it("asks the blanks in order; Not sure yet and Nothing are answers", () => {
    expect(nextTasteBlank(EMPTY_TASTE)).toBe("sponge");
    const t = { ...EMPTY_TASTE, sponge: "Not sure yet" };
    expect(nextTasteBlank(t)).toBe("filling");
    expect(nextTasteBlank({ ...t, filling: "Lemon curd" })).toBe("avoid");
    expect(
      nextTasteBlank({ ...t, filling: "Lemon curd", avoid: ["Nothing"] }),
    ).toBeNull();
  });

  it("Nothing clears the others, any other clears Nothing; consent unless Nothing", () => {
    expect(toggleAvoid(["Nuts", "Dairy"], "Nothing")).toEqual(["Nothing"]);
    expect(toggleAvoid(["Nothing"], "Eggs")).toEqual(["Eggs"]);
    expect(toggleAvoid(["Eggs", "Nuts"], "Eggs")).toEqual(["Nuts"]);
    expect(avoidNeedsConsent(["Nothing"])).toBe(false);
    expect(avoidNeedsConsent(["Gluten"])).toBe(true);
    expect(avoidNeedsConsent([])).toBe(false);
  });

  it("writes the answers into the sentence", () => {
    expect(flavourWords("Red velvet")).toBe("red velvet");
    expect(flavourWords("Surprise me")).toBe("Linda’s choice of");
    expect(flavourWords("Not sure yet")).toBeNull();
    expect(avoidWords(["Nothing"])).toBe("nothing");
    expect(avoidWords(["Nuts", "Vegan"])).toBe("nuts & animal products");
    expect(avoidWords(["Nuts", "Gluten", "Dairy"])).toBe("3 things");
  });

  it("shows a short answer on the indicator and the kitchen line from Settings", () => {
    expect(
      tasteAnswer({ ...EMPTY_TASTE, sponge: "Vanilla", filling: "Lemon curd" }),
    ).toBe("Vanilla · Lemon curd");
    expect(
      tasteAnswer({
        ...EMPTY_TASTE,
        sponge: "Surprise me",
        filling: "Raspberry & cream",
      }),
    ).toBe("Linda’s choice · Raspberry…");
    expect(kitchenLine(["tree nuts", "gluten", "milk"])).toBe(
      "My kitchen also handles tree nuts, gluten and milk — tell me in your notes how strict it needs to be.",
    );
  });
});
