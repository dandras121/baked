import { describe, expect, it } from "vitest";
import { readPostmarkEvent, webhookAllowed } from "./bounces";

const now = new Date("2026-09-09T15:40:00Z");

describe("readPostmarkEvent (§8.4 Failures)", () => {
  it("Delivery → delivered, with its time", () => {
    expect(
      readPostmarkEvent(
        {
          RecordType: "Delivery",
          MessageID: "m1",
          DeliveredAt: "2026-09-09T15:41:00Z",
        },
        now,
      ),
    ).toEqual({
      kind: "delivered",
      messageId: "m1",
      at: new Date("2026-09-09T15:41:00Z"),
    });
  });

  it("a hard bounce, and any bounce Postmark made inactive, is hard; the rest soft", () => {
    const b = (Type: string, Inactive = false) =>
      readPostmarkEvent(
        {
          RecordType: "Bounce",
          MessageID: "m",
          Type,
          Inactive,
          Description: "x",
        },
        now,
      );
    expect(b("HardBounce")).toMatchObject({ kind: "bounce", severity: "hard" });
    expect(b("BadEmailAddress")).toMatchObject({ severity: "hard" });
    expect(b("SoftBounce")).toMatchObject({ severity: "soft" });
    expect(b("Transient")).toMatchObject({ severity: "soft" });
    expect(b("DnsError", true)).toMatchObject({ severity: "hard" });
  });

  it("a spam complaint → spam; an out-of-office or a stray record → nothing", () => {
    expect(
      readPostmarkEvent(
        { RecordType: "SpamComplaint", MessageID: "m", Type: "SpamComplaint" },
        now,
      ),
    ).toMatchObject({ kind: "spam", messageId: "m", at: now });
    expect(
      readPostmarkEvent(
        { RecordType: "Bounce", MessageID: "m", Type: "AutoResponder" },
        now,
      ),
    ).toBeNull();
    expect(
      readPostmarkEvent({ RecordType: "Open", MessageID: "m" }, now),
    ).toBeNull();
    expect(readPostmarkEvent({ RecordType: "Delivery" }, now)).toBeNull();
    expect(readPostmarkEvent(null, now)).toBeNull();
  });
});

describe("webhookAllowed: basic auth, nothing without both set", () => {
  const basic = (s: string) => `Basic ${Buffer.from(s).toString("base64")}`;
  it("the right pair only", () => {
    expect(webhookAllowed(basic("pm:secret"), "pm", "secret")).toBe(true);
    expect(webhookAllowed(basic("pm:wrong"), "pm", "secret")).toBe(false);
    expect(webhookAllowed(null, "pm", "secret")).toBe(false);
    expect(webhookAllowed(basic(":"), "", "")).toBe(false);
  });
});
