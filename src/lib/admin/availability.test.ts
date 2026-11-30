import { describe, expect, it } from "vitest";
import {
  adminDay,
  checkCaps,
  checkClose,
  checkLeadTimes,
  closedRun,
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

describe("§9.11 Change and Close a day / a range", () => {
  it("HOW MANY: daily 1–20, weekly 1–100 and at least the daily", () => {
    expect(checkCaps("2", "9")).toEqual({
      ok: true,
      value: { dailyCap: 2, weeklyCap: 9 },
    });
    expect(checkCaps("0", "101")).toEqual({
      ok: false,
      errors: {
        daily: "1 to 20 cakes a day.",
        weekly: "1 to 100 cakes a week.",
      },
    });
    expect(checkCaps("5", "4").errors).toEqual({
      weekly: "At least as many as in a day.",
    });
    expect(checkCaps("2.5", "").ok).toBe(false);
  });

  it("HOW SOON: 3–60 days, 1–26 weeks", () => {
    expect(checkLeadTimes("5", "3")).toEqual({
      ok: true,
      value: { leadTimeDays: 5, bespokeLeadTimeWeeks: 3 },
    });
    expect(checkLeadTimes("2", "27").errors).toEqual({
      days: "3 to 60 days.",
      weeks: "1 to 26 weeks.",
    });
    expect(checkLeadTimes("60", "26").ok).toBe(true);
  });

  it("a range closes each of its days; from today up to the calendar's last day; a note up to 60", () => {
    const today = "2026-11-02";
    const last = "2027-11-30";
    expect(
      checkClose("2026-12-21", "2026-12-23", " holiday ", today, last),
    ).toEqual({
      ok: true,
      value: {
        days: ["2026-12-21", "2026-12-22", "2026-12-23"],
        note: "holiday",
      },
    });
    expect(checkClose("2026-11-02", "2026-11-02", "", today, last).ok).toBe(
      true,
    );
    expect(
      checkClose("2026-11-01", "2026-11-03", "", today, last).errors,
    ).toEqual({
      from: "Choose today or a later day.",
    });
    expect(
      checkClose("2026-12-23", "2026-12-21", "", today, last).errors,
    ).toEqual({
      to: "Choose the first day or a later one.",
    });
    expect(
      checkClose("", "2027-12-01", "x".repeat(61), today, last).errors,
    ).toEqual({
      from: "Choose a day.",
      to: "Up to 12 months ahead.",
      note: "Up to 60 characters.",
    });
  });

  it("Open this range finds the closed days around a day", () => {
    const closed = new Set([
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-28",
    ]);
    expect(closedRun("2026-12-22", closed)).toEqual({
      from: "2026-12-21",
      to: "2026-12-23",
    });
    expect(closedRun("2026-12-28", closed)).toBeNull();
    expect(closedRun("2026-12-24", closed)).toBeNull();
  });
});
