import { describe, expect, it } from "vitest";
import type { EnquiryAnswers } from "@/lib/bespoke";
import {
  ageLabel,
  dayMonth,
  detailRows,
  detailSubtitle,
  orderFromEnquiry,
  photosLabel,
  replyHref,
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

describe("the detail (§9.10)", () => {
  const today = "2026-12-03";
  it("lists every answer, Not answered for gaps, Prefers only for a phone call", () => {
    const rows = detailRows(
      {
        occasion: "Wedding",
        date: "2027-06-20",
        flexible: true,
        servings: "70 – 120",
        area: "West Lothian",
        venue: "Hopetoun House, EH30 9SL",
        budget: "",
        finish: "Buttercream",
        flavour: "Lemon & elderflower",
        dietary: ["No nuts"],
        callMe: true,
      },
      today,
    );
    expect(rows).toEqual([
      ["Occasion", "Wedding"],
      ["Date", "20 June 2027 · flexible"],
      ["Servings", "70 – 120"],
      ["Where", "West Lothian · Hopetoun House, EH30 9SL"],
      ["Budget", "Not answered"],
      ["Finish", "Buttercream"],
      ["Flavour", "Lemon & elderflower"],
      ["Dietary", "No nuts"],
      ["Prefers", "A phone call"],
    ]);
    const bare = detailRows({}, today);
    expect(bare.map(([, v]) => v)).toEqual(Array(8).fill("Not answered"));
  });
  it("says the occasion, the age and gaps in the subtitle", () => {
    const now = new Date("2026-12-03T12:00:00Z");
    const at = new Date("2026-12-03T08:00:00Z");
    expect(detailSubtitle("Wedding", at, now, false)).toBe(
      "Wedding · sent 4 hours ago",
    );
    expect(detailSubtitle("", at, now, true)).toBe(
      "sent 4 hours ago · sent with gaps",
    );
    expect(
      detailSubtitle("Birthday", new Date("2026-11-24T10:00:00Z"), now, false),
    ).toBe("Birthday · sent 24 November");
  });
  it("opens her mail app with the reference in the subject", () => {
    expect(replyHref("mairi@example.co.uk", "BBL-2026-E-0312")).toBe(
      "mailto:mairi@example.co.uk?subject=Your%20cake%20enquiry%20%E2%80%94%20BBL-2026-E-0312",
    );
    expect(photosLabel(1)).toBe("1 photo attached");
    expect(photosLabel(3)).toBe("3 photos attached");
  });
});

describe("Turn into an order (§9.6 From an enquiry)", () => {
  const mairi = {
    name: "Mairi Sinclair",
    email: "mairi@example.co.uk",
    phone: "+447700900000",
    answers: {
      occasion: "Wedding",
      date: "2027-06-20",
      flexible: false,
      servings: "70 – 120",
      venue: "Hopetoun House, South Queensferry EH30 9SL",
      dietary: ["No nuts", "Other"],
      anything: "  Three tiers, ivory buttercream.  ",
    },
  };
  it("fills the contact, the date, the address and postcode, what it is and the allergy note; serves empty", () => {
    const f = orderFromEnquiry(mairi);
    expect(f).toMatchObject({
      name: "Mairi Sinclair",
      email: "mairi@example.co.uk",
      phone: "07700 900000",
      date: "2027-06-20",
      address: "Hopetoun House",
      town: "South Queensferry",
      postcode: "EH30 9SL",
      what: "Three tiers, ivory buttercream.",
      allergyNote: "No nuts, Other",
      serves: "",
      handover: "delivery",
      total: "",
    });
  });
  it("a new-flow enquiry: Collect opens Collection, the head count fills Serves, sponge and filling join the idea", () => {
    const flow = {
      ...mairi,
      answers: {
        ...mairi.answers,
        v: 2,
        venue: "",
        handover: "collect",
        people: 12,
        servings: "12 people",
        flavour: "Vanilla sponge · Salted caramel filling",
        anything: "Lilac and gold",
      } as Partial<EnquiryAnswers>,
    };
    expect(orderFromEnquiry(flow)).toMatchObject({
      handover: "collection",
      serves: "12",
      address: "",
      what: "Lilac and gold — Vanilla sponge · Salted caramel filling",
    });
    const bring = orderFromEnquiry({
      ...flow,
      answers: {
        ...flow.answers,
        handover: "bring",
        venue: "Hopetoun House, South Queensferry EH30 9SL",
        people: null,
      } as Partial<EnquiryAnswers>,
    });
    expect(bring).toMatchObject({
      handover: "delivery",
      serves: "",
      address: "Hopetoun House",
      town: "South Queensferry",
      postcode: "EH30 9SL",
    });
  });
  it("leaves the date empty when flexible, the e-mail empty without one, and None out of the allergy note", () => {
    const f = orderFromEnquiry({
      ...mairi,
      email: null,
      answers: {
        ...mairi.answers,
        flexible: true,
        venue: "Linlithgow Palace",
        dietary: ["None"],
      },
    });
    expect(f).toMatchObject({
      email: "",
      date: "",
      address: "Linlithgow Palace",
      postcode: "",
      allergyNote: "",
    });
  });
});
