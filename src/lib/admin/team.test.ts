import { describe, expect, it } from "vitest";
import {
  checkMember,
  deviceLabel,
  deviceLine,
  lastUsed,
  peopleLine,
  TEAM_WORDS,
} from "./team";

const now = new Date("2026-12-02T12:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);

describe("Team words (§9.15)", () => {
  it("people line, one or many", () => {
    expect(peopleLine(1)).toBe("1 person can sign in");
    expect(peopleLine(2)).toBe("2 people can sign in");
  });

  it("last used: just now, minutes, hours, yesterday, days", () => {
    expect(lastUsed(ago(20_000), now)).toBe("last used just now");
    expect(lastUsed(ago(60_000), now)).toBe("last used 1 minute ago");
    expect(lastUsed(ago(2 * 60_000), now)).toBe("last used 2 minutes ago");
    expect(lastUsed(ago(3 * 3_600_000), now)).toBe("last used 3 hours ago");
    expect(lastUsed(ago(30 * 3_600_000), now)).toBe("last used yesterday");
    expect(lastUsed(ago(3 * 86_400_000), now)).toBe("last used 3 days ago");
  });

  it("devices: This device, yours, someone else's; the place only when known", () => {
    const d = { device: "Safari on iPhone", name: "Fiona Watt" };
    expect(deviceLabel({ ...d, current: true, mine: true })).toBe(
      "This device",
    );
    expect(deviceLabel({ ...d, current: false, mine: true })).toBe(
      "Safari on iPhone",
    );
    expect(deviceLabel({ ...d, current: false, mine: false })).toBe(
      "Fiona · Safari on iPhone",
    );
    expect(deviceLine("Bathgate", ago(3 * 86_400_000), now)).toBe(
      "Bathgate · last used 3 days ago",
    );
    expect(deviceLine(null, ago(60_000), now)).toBe("last used 1 minute ago");
  });
});

describe("Edit a member: name 2–80, a full address, lower-case", () => {
  it("checks and tidies", () => {
    expect(
      checkMember({ name: "  Fiona   Kerr ", email: " Fiona@Example.co.uk " }),
    ).toEqual({
      ok: true,
      value: { name: "Fiona Kerr", email: "fiona@example.co.uk" },
    });
    expect(checkMember({ name: "F", email: "fiona" })).toEqual({
      ok: false,
      errors: { name: TEAM_WORDS.name, email: TEAM_WORDS.email },
    });
    expect(
      checkMember({ name: "x".repeat(81), email: "a@b.co" }),
    ).toMatchObject({
      ok: false,
      errors: { name: TEAM_WORDS.name },
    });
  });
});
