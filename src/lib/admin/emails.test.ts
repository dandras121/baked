import { describe, expect, it } from "vitest";
import {
  EMAIL_ROWS,
  SWITCH_KEYS,
  checkEmailTexts,
  isSwitchKey,
  isTestKey,
  switchSaved,
  testKey,
} from "./emails";

describe("Emails rows (§9.16, §8.1)", () => {
  it("lists the thirteen rows in the drawn order", () => {
    expect(EMAIL_ROWS.map((r) => r.id)).toEqual([
      "1",
      "2",
      "3",
      "3b",
      "4",
      "5",
      "5b",
      "6",
      "8",
      "12",
      "13",
      "15",
      "18",
    ]);
  });

  it("uses the corrected texts", () => {
    const by = (id: string) => EMAIL_ROWS.find((r) => r.id === id)!;
    expect(by("1").trigger).toBe(
      "A customer pays, or you save an order you added",
    );
    expect(by("2").trigger).toBe("The last day to change the order");
    expect(by("2").when).toBe("8am, two days before");
    expect(by("8").name).toBe("Cancelled");
    expect(by("8").trigger).toBe(
      "An order is cancelled (by the customer or you)",
    );
    expect(by("12").trigger).toBe("A change is saved — by the customer or you");
    expect(by("13").trigger).toBe("Nobody was in is marked");
    expect(by("15").trigger).toBe(
      "You send a payment link, or a change raises a paid order",
    );
  });

  it("switches only 3, 3b, 4, 5 and 18; 5b is not a send", () => {
    expect(
      EMAIL_ROWS.filter((r) => r.state.kind === "switch").map((r) => r.id),
    ).toEqual(["3", "3b", "4", "5", "18"]);
    expect(SWITCH_KEYS).toEqual([
      "onTheDay",
      "collectionDay",
      "dailyList",
      "yearLater",
      "thankYou",
    ]);
    expect(EMAIL_ROWS.find((r) => r.id === "5b")!.state.kind).toBe("none");
    expect(isSwitchKey("dailyList")).toBe(true);
    expect(isSwitchKey("signOff")).toBe(false);
  });

  it("says what turning one off means", () => {
    expect(switchSaved("onTheDay", false)).toBe(
      "Saved — no more On the day e-mails until you turn it back on",
    );
    expect(switchSaved("onTheDay", true)).toBe("Saved");
  });
});

describe("sign-off and note (§11.5)", () => {
  it("accepts 0–40 and 0–300 characters, tidied", () => {
    expect(
      checkEmailTexts({
        signOff: "  Linda  ",
        yearNote: "  Hi  there \n\n\n\nx ",
      }),
    ).toEqual({
      ok: true,
      value: { signOff: "Linda", yearNote: "Hi there \n\nx" },
    });
    expect(checkEmailTexts({ signOff: "", yearNote: "" }).ok).toBe(true);
    expect(
      checkEmailTexts({ signOff: "x".repeat(40), yearNote: "y".repeat(300) })
        .ok,
    ).toBe(true);
  });

  it("refuses longer, with words next to the field", () => {
    const r = checkEmailTexts({
      signOff: "x".repeat(41),
      yearNote: "y".repeat(301),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.signOff).toMatch(/40 characters/);
      expect(r.errors.yearNote).toMatch(/300 characters/);
    }
  });
});

describe("test keys", () => {
  it("are never an order's", () => {
    expect(testKey("1", 5)).toBe("test:1:5");
    expect(isTestKey("test:1:5")).toBe(true);
    expect(isTestKey("order:12:1")).toBe(false);
  });
});
