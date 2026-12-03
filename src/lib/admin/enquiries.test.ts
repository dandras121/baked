import { describe, expect, it } from "vitest";
import {
  ageLabel,
  dayMonth,
  readEnquiryFilter,
  rowLine,
  splitEarlier,
  waitingLine,
} from "./enquiries";

const now = new Date("2026-12-03T12:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);
const H = 3_600_000;

describe("Enquiries list words (§9.10)", () => {
  it("age: minutes, hours, days up to 6, then the date (the year only when not this year)", () => {
    expect(ageLabel(ago(10_000), now)).toBe("just now");
    expect(ageLabel(ago(5 * 60_000), now)).toBe("5 minutes ago");
    expect(ageLabel(ago(4 * H), now)).toBe("4 hours ago");
    expect(ageLabel(ago(1 * H), now)).toBe("1 hour ago");
    expect(ageLabel(ago(25 * H), now)).toBe("1 day ago");
    expect(ageLabel(ago(6 * 24 * H + H), now)).toBe("6 days ago");
    expect(ageLabel(ago(7 * 24 * H), now)).toBe("26 November");
    expect(ageLabel(new Date("2025-12-20T12:00:00Z"), now)).toBe(
      "20 December 2025",
    );
  });

  it("header: waiting = New; the oldest one's age; none: Nothing waiting", () => {
    expect(waitingLine(2, ago(4 * H), now)).toBe(
      "2 waiting · oldest 4 hours ago",
    );
    expect(waitingLine(1, ago(9 * 24 * H), now)).toBe(
      "1 waiting · oldest from 24 November",
    );
    expect(waitingLine(0, null, now)).toBe("Nothing waiting");
  });

  it("the row line: occasion · date or flexible · servings · budget; gaps and ‘Not sure yet’ left out", () => {
    const today = "2026-12-03";
    expect(
      rowLine(
        {
          occasion: "Wedding",
          date: "2027-06-20",
          servings: "70 – 120",
          budget: "£250 – 400",
        },
        today,
      ),
    ).toBe("Wedding · 20 June 2027 · 70–120 · £250–400");
    expect(
      rowLine(
        {
          occasion: "Birthday",
          date: "2026-12-19",
          servings: "Up to 20",
          budget: "Not sure yet",
        },
        today,
      ),
    ).toBe("Birthday · 19 December · Up to 20");
    expect(
      rowLine(
        { occasion: "Corporate", date: "", flexible: true, servings: "" },
        today,
      ),
    ).toBe("Corporate · flexible");
    expect(rowLine({}, today)).toBe("");
    expect(dayMonth("2026-03-14", today)).toBe("14 March");
  });

  it("the filter from the URL", () => {
    expect(readEnquiryFilter("spam")).toBe("spam");
    expect(readEnquiryFilter("nonsense")).toBe("all");
    expect(readEnquiryFilter(undefined)).toBe("all");
  });
});

describe("Earlier (§9.10)", () => {
  const rows = ["new", "replied", "ordered", "closed"].map((status) => ({
    status,
  }));
  it("All puts Ordered and Closed under Earlier", () => {
    expect(splitEarlier(rows, "all")).toEqual({
      top: rows.slice(0, 2),
      earlier: rows.slice(2),
    });
  });
  it("a filter, or a list with nothing open on top, has no Earlier", () => {
    expect(splitEarlier(rows, "closed").earlier).toEqual([]);
    expect(splitEarlier(rows.slice(2), "all")).toEqual({
      top: rows.slice(2),
      earlier: [],
    });
  });
});
