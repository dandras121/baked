import { describe, expect, it } from "vitest";
import { londonInstant } from "@/lib/london-time";
import {
  csvCell,
  csvFileName,
  ordersCsv,
  splitSize,
  type CsvOrder,
} from "./orders-csv";

const order = (over: Partial<CsvOrder> = {}): CsvOrder => ({
  number: "BBL-2026-0147",
  placedAt: londonInstant("2026-08-31", 14, 2),
  date: "2026-09-12",
  handover: "delivery",
  deliveryWindow: "morning",
  collectionTime: null,
  name: "Mairi Sinclair",
  email: "mairi@example.co.uk",
  phone: "+447700900000",
  address: "48 Preston Road",
  town: "Linlithgow",
  postcode: "EH49 6HH",
  allergyNote: "No nuts please",
  status: "confirmed",
  consents: {
    marketing: { wording: "x" },
    terms: { at: "2026-08-31T13:02:00Z" },
  },
  money: {
    totalPence: 28000,
    paidPence: 28000,
    stillToPayPence: 0,
    refundedPence: 0,
  },
  lines: [
    {
      name: "The Lothian",
      sizeLine: "Two tiers · serves 24",
      flavour: "Vanilla sponge",
      options: "Toppings: Fresh berries",
      message: "Happy 30th, Mairi",
      allergenText: "Contains gluten (wheat), eggs and milk.",
      pricePence: 18500,
    },
    {
      name: "Bramble & Cream",
      sizeLine: "Single tier · serves 12",
      flavour: "",
      options: "",
      message: null,
      allergenText: "Contains eggs and milk.",
      pricePence: 9500,
    },
  ],
  ...over,
});

describe("Export CSV (§9.17)", () => {
  it("names the file by London's day", () => {
    expect(csvFileName("2026-12-03")).toBe(
      "bakedbylinda-orders-2026-12-03.csv",
    );
  });
  it("guards formulas and quotes what needs it; the phone column is exempt", () => {
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("+44")).toBe("'+44");
    expect(csvCell("+447700900000", false)).toBe("+447700900000");
    expect(csvCell('Say "hi", Mairi')).toBe('"Say ""hi"", Mairi"');
    expect(csvCell("@home")).toBe("'@home");
    expect(csvCell("-1")).toBe("'-1");
  });
  it("splits the size line", () => {
    expect(splitSize("Two tiers · serves 24")).toEqual({
      tiers: "Two tiers",
      serves: "24",
    });
  });
  it("one row per cake, BOM, CRLF; the order's money on its first row only", () => {
    const csv = ordersCsv([
      order(),
      order({
        number: "BBL-2026-0150",
        status: "cancelled",
        consents: { marketing: null },
        lines: [order().lines[1]],
        money: {
          totalPence: 9500,
          paidPence: 9500,
          stillToPayPence: 0,
          refundedPence: 9500,
        },
      }),
    ]);
    expect(csv.startsWith("﻿Order number,Placed at,Date,")).toBe(true);
    const rows = csv.slice(1).trimEnd().split("\r\n");
    expect(rows).toHaveLength(4);
    expect(rows[1]).toBe(
      [
        "BBL-2026-0147,2026-08-31 14:02,2026-09-12,Delivery,Morning 9am – 12pm",
        'Mairi Sinclair,mairi@example.co.uk,+447700900000,"48 Preston Road, Linlithgow",EH49 6HH',
        'The Lothian,24,Two tiers,Flavour: Vanilla sponge; Toppings: Fresh berries,"Happy 30th, Mairi"',
        '"Contains gluten (wheat), eggs and milk.",No nuts please',
        "185.00,280.00,280.00,0.00,0.00,Confirmed,yes 2026-08-31",
      ].join(","),
    );
    expect(rows[2].split(",").slice(-7)).toEqual([
      "95.00",
      "",
      "",
      "",
      "",
      "Confirmed",
      "yes 2026-08-31",
    ]);
    expect(rows[3]).toMatch(/,95\.00,95\.00,95\.00,0\.00,95\.00,Cancelled,no$/);
  });
});
