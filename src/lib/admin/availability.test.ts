import { describe, expect, it } from "vitest";
import {
  adminDay,
  closeWithOrdersLine,
  slotsLeftThisWeek,
  type AdminCalendarInput,
} from "./availability";

// Monday 2 November 2026; lead time 5 → Saturday 7 November is the first bookable day. Caps 2 a day, 9 a week.
const base: AdminCalendarInput = {
  today: "2026-11-02",
  leadTimeDays: 5,
  dailyCap: 2,
  weeklyCap: 9,
  closed: new Set(),
  booked: new Map(),
  held: new Map(),
};
const withCounts = (
  booked: [string, number][],
  held: [string, number][] = [],
  closed: string[] = [],
): AdminCalendarInput => ({
  ...base,
  booked: new Map(booked),
  held: new Map(held),
  closed: new Set(closed),
});

describe("§9.11 the day labels, each with words", () => {
  it("free, 1 of 2, 2 of 2 (full), with the accessible name", () => {
    const c = withCounts([
      ["2026-11-14", 1],
      ["2026-11-21", 2],
    ]);
    expect(adminDay("2026-11-09", c)).toMatchObject({
      kind: "free",
      label: "free",
      name: "Monday 9 November: free",
    });
    expect(adminDay("2026-11-14", c)).toMatchObject({
      kind: "booked",
      label: "1 of 2",
      name: "Saturday 14 November: 1 of 2 booked",
    });
    expect(adminDay("2026-11-21", c)).toMatchObject({
      kind: "full",
      label: "2 of 2",
      name: "Saturday 21 November: 2 of 2 booked — full",
    });
  });

  it("past (greyed, the count kept), too soon, closed", () => {
    const c = withCounts(
      [
        ["2026-10-31", 2],
        ["2026-11-05", 1],
        ["2026-11-12", 1],
      ],
      [],
      ["2026-11-11", "2026-11-12"],
    );
    expect(adminDay("2026-10-30", c)).toMatchObject({
      kind: "past",
      label: null,
    });
    expect(adminDay("2026-10-31", c)).toMatchObject({
      kind: "past",
      label: "2 of 2",
      name: "Saturday 31 October: past, 2 of 2 booked",
    });
    expect(adminDay("2026-11-04", c)).toMatchObject({
      kind: "too-soon",
      label: "too soon",
    });
    expect(adminDay("2026-11-05", c).label).toBe("1 of 2 · too soon");
    expect(adminDay("2026-11-11", c)).toMatchObject({
      kind: "closed",
      label: "closed",
      name: "Wednesday 11 November: closed by you",
    });
    expect(adminDay("2026-11-12", c).name).toBe(
      "Thursday 12 November: closed by you, 1 cake booked",
    );
  });

  it("customers' holds count towards full and show as +{n} held", () => {
    const c = withCounts(
      [["2026-11-14", 1]],
      [
        ["2026-11-14", 1],
        ["2026-11-10", 1],
      ],
    );
    expect(adminDay("2026-11-14", c)).toMatchObject({
      kind: "full",
      label: "1 of 2",
      heldLabel: "+1 held",
    });
    expect(adminDay("2026-11-10", c)).toMatchObject({
      kind: "free",
      label: "free",
      heldLabel: "+1 held",
      name: "Tuesday 10 November: free, 1 held by customers right now",
    });
  });

  it("a full week makes its other days full; Monday–Sunday", () => {
    const c = withCounts([
      ["2026-11-09", 2],
      ["2026-11-10", 2],
      ["2026-11-11", 2],
      ["2026-11-12", 2],
      ["2026-11-13", 1],
    ]);
    expect(adminDay("2026-11-14", c)).toMatchObject({
      kind: "full",
      label: "full",
      name: "Saturday 14 November: full — the week is full, 0 of 2 booked",
    });
    expect(adminDay("2026-11-13", c)).toMatchObject({
      kind: "full",
      label: "1 of 2 · full",
      name: "Friday 13 November: full — the week is full, 1 of 2 booked",
    });
    expect(adminDay("2026-11-16", c).kind).toBe("free");
  });
});

describe("§13 slots left this week; §9.11 close a day with orders", () => {
  it("max(0, weekly cap − cakes counted Monday–Sunday), holds included", () => {
    expect(slotsLeftThisWeek(base)).toBe(9);
    expect(
      slotsLeftThisWeek(
        withCounts(
          [
            ["2026-11-07", 2],
            ["2026-11-08", 1],
            ["2026-11-09", 2],
          ],
          [["2026-11-06", 1]],
        ),
      ),
    ).toBe(5);
    expect(
      slotsLeftThisWeek({ ...withCounts([["2026-11-07", 2]]), weeklyCap: 1 }),
    ).toBe(0);
  });

  it("the words", () => {
    expect(closeWithOrdersLine("Sat 12 Sep", 2)).toBe(
      "Sat 12 Sep has 2 cakes booked — they stay booked; no new orders.",
    );
    expect(closeWithOrdersLine("Sat 12 Sep", 1)).toBe(
      "Sat 12 Sep has 1 cake booked — they stay booked; no new orders.",
    );
  });
});
