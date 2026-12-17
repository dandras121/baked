import { describe, expect, it } from "vitest";
import {
  cleanFlowEnquiry,
  flowDetailRows,
  flowEmailRows,
  flowErrors,
  flowPageRows,
  flowWithGaps,
  isFlowAnswers,
} from "./bespoke-flow";
import { detailRows, orderFromEnquiry } from "./admin/enquiries";

const details = {
  occasion: "wedding",
  when: { people: 80, date: "2027-06-12" },
  idea: { text: "Three tiers, lilac peonies", pictures: [] },
  taste: {
    sponge: "Vanilla",
    filling: "Salted caramel",
    avoid: ["Nuts"],
    consent: true,
    notes: "Gold leaf please",
  },
  where: {
    handover: "bring",
    place: "Hopetoun House, South Queensferry EH30 9SL",
    budget: 25000,
  },
  about: {
    name: "Mairi Sinclair",
    email: "mairi@example.co.uk",
    phone: "",
    callMe: false,
  },
};
const today = "2026-12-17";

describe("the new flow's enquiry (B8b)", () => {
  it("fills the old keys where they mean the same", () => {
    const e = cleanFlowEnquiry(details);
    expect(e).toMatchObject({
      v: 2,
      occasion: "Wedding",
      date: "2027-06-12",
      servings: "80 people",
      people: 80,
      area: "Bring",
      venue: "Hopetoun House, South Queensferry EH30 9SL",
      budget: "£250",
      budgetPence: 25000,
      flavour: "Vanilla sponge · Salted caramel filling",
      dietary: ["Nuts"],
      dietaryConsent: true,
      anything: "Three tiers, lilac peonies",
      notes: "Gold leaf please",
      name: "Mairi Sinclair",
    });
    expect(isFlowAnswers(e)).toBe(true);
    expect(isFlowAnswers({ occasion: "Wedding" })).toBe(false);
    expect(flowErrors(e, today)).toEqual({});
    expect(flowWithGaps(e)).toBe(false);
  });

  it("drops what is not a drawn pill or in range; “Nothing” is the old None", () => {
    const e = cleanFlowEnquiry({
      ...details,
      occasion: "party",
      when: { people: 151, date: "2027-06-12" },
      taste: {
        sponge: "Pistachio",
        filling: "Not sure yet",
        avoid: ["Nothing", "Bees"],
      },
      where: { handover: "collect", place: "ignored", budget: 12345 },
    });
    expect(e.occasion).toBe("");
    expect(e.people).toBeNull();
    expect(e.sponge).toBe("");
    expect(e.filling).toBe("Not sure yet");
    expect(e.dietary).toEqual(["None"]);
    expect(e.venue).toBe("");
    expect(e.budgetPence).toBeNull();
    expect(flowWithGaps(e)).toBe(true);
    expect(flowErrors(e, today).flow).toMatch(/^Nothing was sent/);
  });

  it("keeps the checks that can never be skipped", () => {
    const e = cleanFlowEnquiry({
      ...details,
      taste: { ...details.taste, consent: false },
      about: { name: "M", email: "", phone: "", callMe: false },
    });
    const errors = flowErrors(e, today);
    expect(errors.name).toBeTruthy();
    expect(errors.contact).toBeTruthy();
    expect(errors.dietaryConsent).toBeTruthy();
  });

  it("e-mail 6 never carries the words typed", () => {
    const e = cleanFlowEnquiry(details);
    const rows = flowEmailRows(e, "12 June 2027", 2, null);
    expect(rows).toContainEqual(["Where", "Bring it to them"]);
    expect(rows).toContainEqual(["Sponge", "Vanilla"]);
    expect(rows).toContainEqual(["To avoid", "Nuts"]);
    expect(JSON.stringify(rows)).not.toMatch(/Hopetoun|peonies|Gold leaf/);
  });

  it("the page and the admin read every answer", () => {
    const e = cleanFlowEnquiry(details);
    const page = flowPageRows(
      e,
      { email: "mairi@example.co.uk", phone: null },
      "12 June 2027",
      0,
    );
    expect(page).toContainEqual(["Notes for Linda", "“Gold leaf please”"]);
    expect(page).toContainEqual([
      "Where",
      "Hopetoun House, South Queensferry EH30 9SL",
    ]);
    expect(flowDetailRows(e, "12 June 2027")).toContainEqual([
      "Filling",
      "Salted caramel",
    ]);
    expect(detailRows(e, today).map((r) => r[0])).toEqual([
      "Occasion",
      "Date",
      "People",
      "Where",
      "Budget",
      "Sponge",
      "Filling",
      "To avoid",
    ]);
  });

  it("turns into an order with the venue, the idea and the taste", () => {
    const e = cleanFlowEnquiry(details);
    const form = orderFromEnquiry({
      name: e.name,
      email: e.email,
      phone: null,
      answers: e,
    });
    expect(form.postcode).toBe("EH30 9SL");
    expect(form.town).toBe("South Queensferry");
    expect(form.what).toBe(
      "Three tiers, lilac peonies — Vanilla sponge · Salted caramel filling",
    );
    expect(form.allergyNote).toBe("Nuts");
  });
});
