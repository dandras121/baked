import { describe, expect, it } from "vitest";
import {
  againKey,
  againQuestion,
  canFixAndSend,
  canSendAgain,
  emailName,
  resultOf,
  whenLabel,
  type AgainFacts,
} from "./email-log";

// 2 December 2026, 11:00 London.
const now = new Date(Date.UTC(2026, 11, 2, 11, 0));
const base: AgainFacts = {
  number: "1",
  status: "sent",
  order: {
    status: "confirmed",
    date: "2026-12-12",
    kind: "catalogue",
    customerEmails: true,
  },
  orderGone: false,
  attemptRecordedOn: null,
  payOpen: null,
  listOpen: null,
};
const f = (
  over: Partial<AgainFacts>,
  order: Partial<NonNullable<AgainFacts["order"]>> = {},
) => ({
  ...base,
  ...over,
  order: { ...base.order!, ...order },
});

describe("send log rows (§9.16)", () => {
  it("names each send as the Emails screen does", () => {
    expect(emailName("order-confirmed", {}, "order:1:1:1")).toBe(
      "Order confirmed",
    );
    expect(emailName("cancelled", {}, "order:1:8")).toBe("Cancelled");
    expect(emailName("order-link", {}, "link:x:1")).toBe("Your order link");
    expect(emailName("complaint-received", {}, "complaint:C:17")).toBe(
      "Complaint received",
    );
    expect(emailName("alert", { kind: "new-order" }, "alert:new-order:1")).toBe(
      "New order",
    );
    expect(
      emailName("two-days-before", {}, "order:1:2:2026-12-12:again:5"),
    ).toBe("Two days before (sent again)");
  });

  it("reads the result and the time", () => {
    expect(resultOf("queued")).toBe("Queued");
    expect(resultOf("sent")).toBe("Sent");
    expect(resultOf("failed-too-late")).toBe("Failed");
    expect(whenLabel(new Date("2026-08-31T13:12:00Z"), now)).toBe(
      "31 Aug · 14:12",
    );
    expect(whenLabel(new Date("2025-12-31T09:05:00Z"), now)).toBe(
      "31 Dec 2025 · 09:05",
    );
  });

  it("one Send again key per 10 seconds, tied to the first send", () => {
    const a = againKey("order:4:1:4", new Date(1_000_000));
    expect(a).toBe("order:4:1:4:again:100");
    expect(againKey("order:4:1:4", new Date(1_009_999))).toBe(a);
    expect(againKey("order:4:1:4", new Date(1_010_000))).not.toBe(a);
  });

  it("asks with the first name, or the address", () => {
    expect(againQuestion("Order confirmed", "Mairi Sinclair")).toBe(
      "Send “Order confirmed” to Mairi again?",
    );
    expect(
      againQuestion("Your order link (sent again)", "neil@example.co"),
    ).toBe("Send “Your order link” to neil@example.co again?");
  });
});

describe("Send again (§9.16, §8.4)", () => {
  it("customer e-mails once tried; never e-mail 4, alerts, queued or a deleted order's", () => {
    expect(canSendAgain(base, now)).toBe(true);
    expect(canSendAgain(f({ status: "failed" }), now)).toBe(true);
    expect(canSendAgain(f({ status: "queued" }), now)).toBe(false);
    expect(canSendAgain(f({ number: "4" }), now)).toBe(false);
    expect(canSendAgain(f({ number: null }), now)).toBe(false);
    expect(canSendAgain(f({ orderGone: true }), now)).toBe(false);
  });

  it("on a cancelled or refunded order only 8 and 16", () => {
    for (const status of ["cancelled", "refunded"]) {
      expect(canSendAgain(f({ number: "8" }, { status }), now)).toBe(true);
      expect(canSendAgain(f({ number: "16" }, { status }), now)).toBe(true);
      expect(canSendAgain(f({ number: "1" }, { status }), now)).toBe(false);
      expect(canSendAgain(f({ number: "12" }, { status }), now)).toBe(false);
    }
  });

  it("2 until D-2, 3 and 3b until the date", () => {
    expect(canSendAgain(f({ number: "2" }, { date: "2026-12-04" }), now)).toBe(
      true,
    );
    expect(canSendAgain(f({ number: "2" }, { date: "2026-12-03" }), now)).toBe(
      false,
    );
    expect(canSendAgain(f({ number: "3" }, { date: "2026-12-02" }), now)).toBe(
      true,
    );
    expect(canSendAgain(f({ number: "3b" }, { date: "2026-12-01" }), now)).toBe(
      false,
    );
  });

  it("13 while its link is open, 15 while its payment link is open, 5 and 18 unless stopped", () => {
    expect(
      canSendAgain(f({ number: "13", attemptRecordedOn: "2026-12-02" }), now),
    ).toBe(true);
    expect(
      canSendAgain(f({ number: "13", attemptRecordedOn: "2026-12-01" }), now),
    ).toBe(false);
    expect(canSendAgain(f({ number: "15", payOpen: true }), now)).toBe(true);
    expect(canSendAgain(f({ number: "15", payOpen: false }), now)).toBe(false);
    expect(canSendAgain(f({ number: "5", listOpen: true }), now)).toBe(true);
    expect(canSendAgain(f({ number: "5", listOpen: false }), now)).toBe(false);
    expect(canSendAgain(f({ number: "18", listOpen: false }), now)).toBe(false);
  });

  it("a manual order with customer e-mails Off: not the e-mails it never gets", () => {
    const off = { kind: "manual", customerEmails: false };
    expect(canSendAgain(f({ number: "1" }, off), now)).toBe(true);
    expect(canSendAgain(f({ number: "12" }, off), now)).toBe(false);
    expect(
      canSendAgain(f({ number: "5", listOpen: true }, { kind: "manual" }), now),
    ).toBe(false);
  });
});

describe("Fix and send (§9.16, §8.4)", () => {
  const b = (
    over: Partial<AgainFacts> = {},
    order: Partial<NonNullable<AgainFacts["order"]>> = {},
    flagged = true,
  ) => ({ ...f({ status: "bounced", ...over }, order), flagged });

  it("a bounced e-mail goes again only through Fix and send", () => {
    expect(canSendAgain(f({ status: "bounced" }), now)).toBe(false);
    expect(canFixAndSend(b(), now)).toBe(true);
    expect(canFixAndSend(b({ status: "sent" }), now)).toBe(false);
    expect(canFixAndSend(b({ status: "failed" }), now)).toBe(false);
  });

  it("only while the order or enquiry says “E-mail bounced” and Send again's rules allow it", () => {
    expect(canFixAndSend(b({}, {}, false), now)).toBe(false);
    expect(canFixAndSend(b({ number: "4" }), now)).toBe(false);
    expect(canFixAndSend(b({ number: "2" }, { date: "2026-12-03" }), now)).toBe(
      false,
    );
    expect(
      canFixAndSend(b({ number: "1" }, { status: "cancelled" }), now),
    ).toBe(false);
    expect(canFixAndSend(b({ number: "5", listOpen: false }), now)).toBe(false);
  });
});
