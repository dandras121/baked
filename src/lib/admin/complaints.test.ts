import { describe, expect, it } from "vitest";
import { londonInstant } from "@/lib/london-time";
import { complaintRowSide, sentLine } from "./complaints";

describe("complaints in the admin (§9.10, 1801:13318 / 1801:13365)", () => {
  const at = londonInstant("2026-09-14", 18, 42);
  it("a row: the matched order or the typed number or “No order”, and a short date", () => {
    expect(
      complaintRowSide("BBL-2026-0147", "BBL-2026-0147", at, "2026-12-03"),
    ).toBe("BBL-2026-0147 · 14 Sep");
    expect(complaintRowSide(null, "BBL-2026-0999", at, "2026-12-03")).toBe(
      "BBL-2026-0999 · 14 Sep",
    );
    expect(complaintRowSide(null, null, at, "2026-12-03")).toBe(
      "No order · 14 Sep",
    );
    expect(complaintRowSide(null, null, at, "2027-01-10")).toBe(
      "No order · 14 Sep 2026",
    );
  });
  it("sent: the weekday, the date and the 24-hour London time", () => {
    expect(sentLine(at, "2026-12-03")).toBe("Monday 14 September, 18:42");
    expect(sentLine(londonInstant("2026-11-01", 9, 5), "2027-02-01")).toBe(
      "Sunday 1 November 2026, 09:05",
    );
  });
});
