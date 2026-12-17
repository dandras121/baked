import { describe, expect, it } from "vitest";
import {
  type Details,
  plusBits,
  replyLine,
  summaryLines,
  summaryRows,
} from "./summary";

const full: Details = {
  occasion: "wedding",
  when: { people: 80, date: "2027-06-12" },
  idea: {
    text: "Three tiers, peonies",
    pictures: [
      { id: "a", name: "a.jpg", thumb: "" },
      { id: "b", name: "b.jpg", thumb: "" },
    ],
  },
  taste: {
    sponge: "Vanilla",
    filling: "Salted caramel",
    avoid: ["Nuts"],
    consent: true,
    notes: "",
  },
  where: { handover: "bring", place: "Hopetoun House", budget: 25000 },
  about: {
    name: "Mairi Sinclair",
    email: "mairi@example.co.uk",
    phone: "",
    callMe: false,
  },
};

const read = (lines: ReturnType<typeof summaryLines>) =>
  lines
    .map((l) =>
      l
        .map((p) => (typeof p === "string" ? p : `[${p.words ?? "???"}]`))
        .join(""),
    )
    .join(" / ");

describe("the summary", () => {
  it("reads as drawn", () => {
    expect(read(summaryLines(full, "Winchburgh"))).toBe(
      "A [wedding] cake for [80 people] on [12.06.27], / a [vanilla] sponge with [salted caramel] filling, / [nuts] to avoid, brought to [Hopetoun House], / for around [£250].",
    );
  });

  it("keeps open answers as ??? and drops the “a” for Linda’s choice", () => {
    const d: Details = {
      ...full,
      occasion: "adults",
      when: { people: 1, date: "2027-06-12" },
      taste: {
        sponge: "Surprise me",
        filling: "Not sure yet",
        avoid: ["Nothing"],
        consent: false,
        notes: "",
      },
      where: { handover: "collect", place: "", budget: null },
    };
    expect(read(summaryLines(d, "Winchburgh"))).toBe(
      "A [grown-up] cake for [1 person] on [12.06.27], / [Linda’s choice of] sponge with [???] filling, / [nothing] to avoid, collected in [Winchburgh], / for around [???].",
    );
  });

  it("each answer goes back to its step", () => {
    const steps = summaryLines(full, "W")
      .flat()
      .filter((p) => typeof p !== "string")
      .map((p) => `${p.key}:${p.step}`);
    expect(steps).toEqual([
      "occasion:1",
      "people:2",
      "date:2",
      "sponge:4",
      "filling:4",
      "avoid:4",
      "place:5",
      "budget:5",
    ]);
  });

  it("lists what came besides", () => {
    expect(plusBits(full).map((b) => b.words)).toEqual([
      "your idea",
      "2 pictures",
    ]);
    const d = {
      ...full,
      idea: { text: "", pictures: [full.idea!.pictures[0]] },
      taste: { ...full.taste!, notes: "x" },
    };
    expect(plusBits(d).map((b) => `${b.words}:${b.step}`)).toEqual([
      "your notes:4",
      "1 picture:3",
    ]);
  });

  it("says where the reply goes", () => {
    expect(replyLine(full.about)?.to).toBe("mairi@example.co.uk");
    const phone = replyLine({
      ...full.about!,
      email: "",
      phone: "07700 900123",
    });
    expect(phone?.before).toBe("I’ll ring you on ");
    expect(replyLine(undefined)).toBeNull();
  });
});

describe("the phone's summary list (1912:15023)", () => {
  it("reads as drawn, each row going back to its step", () => {
    const rows = summaryRows(full, "Winchburgh");
    expect(rows.map((r) => [r.label, r.words, r.step])).toEqual([
      ["Occasion", "Wedding", 1],
      ["When", "12.06.27 · 80 people", 2],
      ["Your idea", "notes + 2 pictures", 3],
      ["Taste", "vanilla sponge, salted caramel filling", 4],
      ["To avoid", "nuts", 4],
      ["Where", "Hopetoun House", 5],
      ["Budget", "around £250", 5],
      ["You", "Mairi Sinclair · mairi@example.co.uk", 6],
    ]);
  });

  it("shows ??? for what is still open, and what there is of a half answer", () => {
    const rows = summaryRows(
      {
        occasion: "kids",
        taste: {
          sponge: "Vanilla",
          filling: null,
          avoid: [],
          consent: false,
          notes: "",
        },
        where: { handover: "collect", place: "", budget: null },
      } as unknown as Details,
      "Winchburgh",
    );
    const by = Object.fromEntries(rows.map((r) => [r.key, r.words]));
    expect(by).toMatchObject({
      occasion: "Kid’s party",
      when: null,
      idea: null,
      taste: "vanilla sponge",
      avoid: null,
      place: "collected in Winchburgh",
      budget: null,
      you: null,
    });
  });
});
