import { describe, expect, it } from "vitest";
import {
  checkInvite,
  checkMember,
  deviceLabel,
  deviceLine,
  INVITE,
  invitedLine,
  JOIN_WORDS,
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

describe("Invites (§9.15, §9.2)", () => {
  it("Invite someone: name, address and a role chosen", () => {
    expect(
      checkInvite({
        name: " Fiona Watt ",
        email: "Fiona@Example.co.uk",
        role: "helper",
      }),
    ).toEqual({
      ok: true,
      value: {
        name: "Fiona Watt",
        email: "fiona@example.co.uk",
        role: "helper",
      },
    });
    expect(
      checkInvite({ name: "Fiona", email: "fiona@x.co", role: "" }),
    ).toEqual({
      ok: false,
      errors: { role: TEAM_WORDS.role },
    });
    expect(checkInvite({ name: "F", email: "nope", role: "boss" })).toEqual({
      ok: false,
      errors: {
        name: TEAM_WORDS.name,
        email: TEAM_WORDS.email,
        role: TEAM_WORDS.role,
      },
    });
  });

  it("the invited line: London date, the year only when not this year, and when the link has run out", () => {
    const at = new Date("2026-12-01T23:30:00Z");
    const open = new Date("2026-12-08T23:30:00Z");
    expect(invitedLine(at, open, now)).toBe("Invited 1 Dec");
    expect(invitedLine(at, now, now)).toBe(
      "Invited 1 Dec · the link has run out",
    );
    expect(invitedLine(new Date("2025-12-31T12:00:00Z"), open, now)).toBe(
      "Invited 31 Dec 2025",
    );
    // 00:30 in London on 1 June is 31 May in UTC.
    expect(invitedLine(new Date("2026-05-31T23:30:00Z"), open, now)).toBe(
      "Invited 1 Jun",
    );
  });

  it("the Join page words", () => {
    expect(JOIN_WORDS.title("helper")).toBe("Join Baked by Linda as Helper");
    expect(JOIN_WORDS.title("owner")).toBe("Join Baked by Linda as Owner");
    expect(INVITE.days).toBe(7);
  });
});
