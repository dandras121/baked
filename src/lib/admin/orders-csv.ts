// Export CSV (§9.17): every order the current filter and search match, one row per cake, UTF-8 with a BOM. An
// order's money is on its first row only, so a sum never counts an order twice; customer text never runs as a formula.
import { WINDOWS } from "@/lib/handover";
import {
  londonDate,
  formatAdminTime,
  type CalendarDate,
} from "@/lib/london-time";

export const CSV_COLUMNS = [
  "Order number",
  "Placed at",
  "Date",
  "Handover",
  "Window or collection time",
  "Name",
  "Email",
  "Phone",
  "Address",
  "Postcode",
  "Cake",
  "Serves",
  "Tiers",
  "Options",
  "Inscription",
  "Allergens",
  "Allergy note",
  "Line price",
  "Order total",
  "Paid so far",
  "Still to pay",
  "Refunded",
  "Status",
  "Marketing consent",
] as const;

export type CsvOrder = {
  number: string;
  placedAt: Date;
  date: string;
  handover: string;
  deliveryWindow: string | null;
  collectionTime: string | null;
  name: string;
  email: string;
  phone: string;
  address: string | null;
  town: string | null;
  postcode: string | null;
  allergyNote: string | null;
  status: string;
  consents: unknown;
  money: {
    totalPence: number;
    paidPence: number;
    stillToPayPence: number;
    refundedPence: number;
  };
  lines: {
    name: string;
    sizeLine: string;
    flavour: string;
    options: string;
    message: string | null;
    allergenText: string;
    pricePence: number;
  }[];
};

/** “2026-12-03” — the file name's day is London's. */
export const csvFileName = (today: CalendarDate) =>
  `bakedbylinda-orders-${today}.csv`;

const pounds = (pence: number) => (pence / 100).toFixed(2);

/** One cell: quoted when it needs to be; text starting with = + - @ gets a leading ' (never the phone column). */
export function csvCell(value: string, formulaSafe = true) {
  const v = formulaSafe && /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** “Two tiers · serves 24” → serves “24”, tiers “Two tiers”. */
export function splitSize(sizeLine: string) {
  const m = sizeLine.match(/^(.*?)\s*·\s*serves\s+(.+)$/);
  return m ? { tiers: m[1], serves: m[2] } : { tiers: sizeLine, serves: "" };
}

function windowOrTime(o: CsvOrder) {
  if (o.handover === "collection") return o.collectionTime ?? "";
  const w = WINDOWS.find((x) => x.key === o.deliveryWindow);
  return w ? `${w.name} ${w.times}` : "";
}

function marketing(consents: unknown) {
  const c = consents as {
    marketing?: unknown;
    terms?: { at?: string };
  } | null;
  if (!c?.marketing) return "no";
  return c.terms?.at ? `yes ${londonDate(new Date(c.terms.at))}` : "yes";
}

const STATUS: Record<string, string> = {
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export function ordersCsv(list: CsvOrder[]) {
  const rows: string[][] = [];
  for (const o of list) {
    const placed = `${londonDate(o.placedAt)} ${formatAdminTime(o.placedAt)}`;
    const address = [o.address, o.town].filter(Boolean).join(", ");
    const lines = o.lines.length ? o.lines : [null];
    lines.forEach((l, i) => {
      const size = l ? splitSize(l.sizeLine) : { tiers: "", serves: "" };
      const options = l
        ? [l.flavour && `Flavour: ${l.flavour}`, l.options]
            .filter(Boolean)
            .join("; ")
        : "";
      const first = i === 0;
      rows.push([
        o.number,
        placed,
        o.date,
        o.handover === "collection" ? "Collection" : "Delivery",
        windowOrTime(o),
        o.name,
        o.email,
        o.phone,
        address,
        o.postcode ?? "",
        l?.name ?? "",
        size.serves,
        size.tiers,
        options,
        l?.message ?? "",
        l?.allergenText ?? "",
        o.allergyNote ?? "",
        l ? pounds(l.pricePence) : "",
        first ? pounds(o.money.totalPence) : "",
        first ? pounds(o.money.paidPence) : "",
        first ? pounds(o.money.stillToPayPence) : "",
        first ? pounds(o.money.refundedPence) : "",
        STATUS[o.status] ?? o.status,
        marketing(o.consents),
      ]);
    });
  }
  const phone = CSV_COLUMNS.indexOf("Phone");
  const text = [
    CSV_COLUMNS.map((c) => csvCell(c)),
    ...rows.map((r) => r.map((v, i) => csvCell(v, i !== phone))),
  ]
    .map((r) => r.join(","))
    .join("\r\n");
  return `﻿${text}\r\n`;
}
