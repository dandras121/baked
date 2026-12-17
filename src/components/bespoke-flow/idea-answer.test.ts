import { describe, expect, it } from "vitest";
import { ideaAnswer } from "./idea-answer";

describe("step 3 answer on the indicator", () => {
  it("shows a short idea whole", () => {
    expect(ideaAnswer("  Lemon drizzle  ", 0)).toBe("Lemon drizzle");
  });
  it("cuts a long idea at a word, with an ellipsis", () => {
    expect(ideaAnswer("A two-tier lemon cake with pressed flowers", 2)).toBe(
      "A two-tier lemon cake…",
    );
    expect(ideaAnswer("Something like this, with roses", 0)).toBe(
      "Something like this…",
    );
  });
  it("names the pictures when there are no words", () => {
    expect(ideaAnswer("", 1)).toBe("1 picture");
    expect(ideaAnswer(" ", 3)).toBe("3 pictures");
  });
});
