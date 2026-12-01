import { describe, expect, it } from "vitest";
import { checkedWords, isNew, reviewsHeader } from "./reviews";

const now = new Date("2026-12-01T10:00:00Z");

describe("§9.12 the admin Google reviews words", () => {
  it("last checked: today, yesterday, or the date; London time, 24-hour", () => {
    expect(checkedWords(new Date("2026-12-01T03:00:00Z"), now)).toBe(
      "today, 03:00",
    );
    expect(checkedWords(new Date("2026-11-30T03:00:00Z"), now)).toBe(
      "yesterday, 03:00",
    );
    expect(checkedWords(new Date("2026-11-28T03:05:00Z"), now)).toBe(
      "28 Nov, 03:05",
    );
    // Summer time: 02:00 UTC is 03:00 in London.
    expect(
      checkedWords(
        new Date("2026-07-01T02:00:00Z"),
        new Date("2026-07-01T12:00:00Z"),
      ),
    ).toBe("today, 03:00");
  });

  it("the header line", () => {
    expect(
      reviewsHeader({
        total: 63,
        withText: 58,
        ratingTenths: 49,
        checkedAt: new Date("2026-12-01T03:00:00Z"),
        now,
      }),
    ).toBe(
      "63 reviews on Google · 58 with text show on the home page · ★ 4.9 · last checked today, 03:00",
    );
    expect(
      reviewsHeader({
        total: null,
        withText: 0,
        ratingTenths: null,
        checkedAt: null,
        now,
      }),
    ).toBe("0 with text show on the home page · not checked yet");
  });

  it("New for a week", () => {
    expect(isNew(new Date("2026-11-25T10:00:01Z"), now)).toBe(true);
    expect(isNew(new Date("2026-11-24T10:00:00Z"), now)).toBe(false);
  });
});
