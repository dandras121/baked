import { describe, expect, it } from "vitest";
import {
  bespokeMonths,
  nextBlank,
  sentenceDate,
  whenAnswer,
} from "./when-answers";

describe("step 2 answers", () => {
  it("writes the day as 31.12.26", () => {
    expect(sentenceDate("2026-12-31")).toBe("31.12.26");
    expect(sentenceDate("2027-01-05")).toBe("05.01.27");
  });

  it("names the answer on the indicator", () => {
    expect(whenAnswer({ people: 4, date: "2026-12-31" })).toBe(
      "4 people · 31.12.26",
    );
    expect(whenAnswer({ people: 1, date: "2026-12-31" })).toBe(
      "1 person · 31.12.26",
    );
  });

  it("goes to the first blank without an answer; 0 people is no answer", () => {
    expect(nextBlank({ people: null, date: null })).toBe("people");
    expect(nextBlank({ people: 0, date: "2027-01-02" })).toBe("people");
    expect(nextBlank({ people: 12, date: null })).toBe("date");
    expect(nextBlank({ people: 12, date: "2027-01-02" })).toBeNull();
  });

  it("offers every day from tomorrow to two years ahead, the rest greyed out", () => {
    const { months, longDates } = bespokeMonths("2026-12-16");
    expect(months[0].key).toBe("2026-12");
    expect(months[0].label).toBe("December 2026");
    expect(months[0].lead).toBe(1); // 1 December 2026 is a Tuesday
    expect(months.at(-1)!.key).toBe("2028-12");
    const all = months.flatMap((m) => m.days);
    const state = (d: string) => all.find((x) => x.date === d)!.state;
    expect(state("2026-12-16")).toBe("past");
    expect(state("2026-12-17")).toBe("available");
    expect(state("2028-12-16")).toBe("available");
    expect(state("2028-12-17")).toBe("past");
    expect(longDates["2026-12-31"]).toBe("Thursday 31 December");
    expect(longDates["2027-01-02"]).toBe("Saturday 2 January 2027");
  });
});
