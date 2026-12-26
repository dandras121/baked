// Enquiries (§9.10; 936:8383, phone 1251:9371): the statuses, the filters, the header and the row words — the rules
// that need no database.
import type { EnquiryAnswers } from "@/lib/bespoke";
import { flowDetailRows, isFlowAnswers } from "@/lib/bespoke-flow";
import { EMPTY_FORM, type AddOrderForm } from "@/lib/admin/add-order";
import { isUkPostcode, normalisePostcode } from "@/lib/handover";
import { phoneForPeople } from "@/lib/phone";
import { londonDate, type CalendarDate } from "@/lib/london-time";

export type EnquiryStatus = "new" | "replied" | "ordered" | "closed" | "spam";

export const ENQUIRY_TAG: Record<EnquiryStatus, string> = {
  new: "New",
  replied: "Replied",
  ordered: "Ordered",
  closed: "Closed",
  spam: "Possible spam",
};

export const ENQUIRY_FILTERS = [
  { key: "all", label: "All" },
  { key: "new", label: "New" },
  { key: "replied", label: "Replied" },
  { key: "ordered", label: "Ordered" },
  { key: "closed", label: "Closed" },
  { key: "spam", label: "Possible spam" },
] as const;

export type EnquiryFilter = (typeof ENQUIRY_FILTERS)[number]["key"];

/** The filter from the URL; anything else reads as All. Possible spam is offered only while there is any. */
export function readEnquiryFilter(v: string | undefined): EnquiryFilter {
  return ENQUIRY_FILTERS.find((f) => f.key === v)?.key ?? "all";
}

/** “New and Replied on top, Ordered and Closed under ‘Earlier’” (§9.10). */
export const isOpen = (s: string) => s === "new" || s === "replied";

/** All splits the list at the first Ordered or Closed row, under “Earlier”; a filter, or no open row, does not. */
export function splitEarlier<T extends { status: string }>(
  rows: T[],
  filter: EnquiryFilter,
) {
  const at = rows.findIndex((r) => !isOpen(r.status));
  if (filter !== "all" || at <= 0) return { top: rows, earlier: [] as T[] };
  return { top: rows.slice(0, at), earlier: rows.slice(at) };
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** “20 June 2027”, “3 October” — the year only when it is not this year (§9.10 row). */
export function dayMonth(date: CalendarDate, today: CalendarDate) {
  const [y, m, d] = date.split("-").map(Number);
  const year = String(y) === today.slice(0, 4) ? "" : ` ${y}`;
  return `${d} ${MONTHS[m - 1]}${year}`;
}

/** “4 hours ago”, “1 day ago” … up to 6 days, then the date (§9.10); under an hour “just now” / “{n} minutes ago”. */
export function ageLabel(at: Date, now: Date) {
  const mins = Math.max(0, Math.floor((now.getTime() - at.getTime()) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days <= 6) return `${days} day${days === 1 ? "" : "s"} ago`;
  return dayMonth(londonDate(at), londonDate(now));
}

/** The header (§9.10): “{2} waiting · oldest {4 hours} ago”; none waiting: “Nothing waiting”. Waiting = New. */
export function waitingLine(waiting: number, oldest: Date | null, now: Date) {
  if (!waiting || !oldest) return "Nothing waiting";
  const age = ageLabel(oldest, now);
  // Past 6 days the age is a date: “oldest from 12 November”.
  return `${waiting} waiting · oldest ${/ago$|just now/.test(age) ? age : `from ${age}`}`;
}

const tidy = (v: string) => v.replace(/\s*–\s*/g, "–");

/**
 * The row's second line (§9.10): occasion · date (or “flexible”) · servings · budget, gaps left out; “Not sure yet”
 * says nothing here, so it is left out too.
 */
export function rowLine(
  a: {
    occasion?: string;
    date?: string;
    flexible?: boolean;
    servings?: string;
    budget?: string;
  },
  today: CalendarDate,
) {
  const answer = (v: string | undefined) =>
    v && v.trim() && v !== "Not sure yet" ? tidy(v.trim()) : null;
  const date =
    a.date && /^\d{4}-\d{2}-\d{2}$/.test(a.date)
      ? dayMonth(a.date, today)
      : a.flexible
        ? "flexible"
        : null;
  return [answer(a.occasion), date, answer(a.servings), answer(a.budget)]
    .filter(Boolean)
    .join(" · ");
}

export const ENQUIRY_WORDS = {
  notice:
    "Reply by email from your own inbox. Once you have agreed it, use Turn into an order — an enquiry never becomes an order by itself.",
  earlier: "Earlier",
  empty: "No enquiries here.",
  emptyAll: "No enquiries yet.",
};

const NOT_ANSWERED = "Not answered";
const or = (v: string | undefined) => v?.trim() || NOT_ANSWERED;

/** “20 June 2027 · flexible” (936:8459): the year only when not this year, as in the list. */
function detailDate(a: Partial<EnquiryAnswers>, today: CalendarDate) {
  if (!a.date || !/^\d{4}-\d{2}-\d{2}$/.test(a.date))
    return a.flexible ? "Flexible — no date yet" : NOT_ANSWERED;
  const d = dayMonth(a.date, today);
  return a.flexible ? `${d} · flexible` : d;
}

/**
 * WHAT THEY ASKED FOR (§9.10 Detail; 936:8459): every answer, “Not answered” for a gap; Prefers only when they asked
 * for a phone call. Dietary answers cleared after 90 days (§10.10) read “Not answered”.
 */
export function detailRows(
  a: Partial<EnquiryAnswers>,
  today: CalendarDate,
): [string, string][] {
  if (isFlowAnswers(a)) return flowDetailRows(a, detailDate(a, today));
  const where = [a.area, a.venue?.trim()].filter(Boolean).join(" · ");
  const rows: [string, string][] = [
    ["Occasion", or(a.occasion)],
    ["Date", detailDate(a, today)],
    ["Servings", or(a.servings)],
    ["Where", or(where)],
    ["Budget", or(a.budget)],
    ["Finish", or(a.finish)],
    ["Flavour", or(a.flavour)],
    ["Dietary", a.dietary?.length ? a.dietary.join(", ") : NOT_ANSWERED],
  ];
  if (a.callMe) rows.push(["Prefers", "A phone call"]);
  return rows;
}

/** “Wedding · sent 4 hours ago” (936:8459); past 6 days “sent 24 November”; “· sent with gaps” (§9.10). */
export function detailSubtitle(
  occasion: string | undefined,
  at: Date,
  now: Date,
  withGaps: boolean,
) {
  return [
    occasion?.trim(),
    `sent ${ageLabel(at, now)}`,
    withGaps && "sent with gaps",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Reply by email (§7.3): her own mail app, subject “Your cake enquiry — {reference}”. */
export const replyHref = (email: string, reference: string) =>
  `mailto:${email}?subject=${encodeURIComponent(`Your cake enquiry — ${reference}`)}`;

/** “3 photos attached” (936:8459), “1 photo attached”. */
export const photosLabel = (n: number) =>
  `${n} photo${n === 1 ? "" : "s"} attached`;

export const DETAIL_WORDS = {
  asked: "What they asked for",
  words: "In their words",
  notes: "Their notes",
  next: "What next",
  reply: "Reply by email",
  replyNote: (first: string, reference: string) =>
    `Opens your email with ${first}’s address and the reference ${reference} in the subject. Agree the cake, the date and the price there.`,
  ringNote:
    "There is no e-mail address. Ring them to agree the cake, the date and the price.",
  turn: "Turn into an order",
  turnNote:
    "Opens Add an order with everything above filled in. Add the date, the price and anything you agreed, then save.",
  close: "Close this enquiry",
  closeNote:
    "For one you cannot take, or one that went quiet. Nothing is sent to the customer. Enquiries that do not become an order are deleted 12 months after they were sent.",
  closeTitle: (first: string) =>
    `Close this enquiry? Nothing is sent to ${first}.`,
  closeIt: "Close it",
  keepIt: "Keep it",
  closed: "Closed — nothing was sent to the customer.",
  reopen: "Reopen",
  reopenNote: (back: string) => `Reopen puts it back to ${back}.`,
  spamNote:
    "This came in as possible spam: a field people cannot see was filled in. Nothing was sent to you or to them.",
  notSpam: "Not spam",
  notSpamNote:
    "Moves it to New and sends the New enquiry e-mail to you and the confirmation to them.",
  movedToNew: "Moved to New — the e-mails are on their way.",
  orderedBefore: "Has ordered before",
  thatDay: (booked: number, cap: number) =>
    `That day: ${booked} of ${cap} booked`,
  failed: "That did not work — nothing changed. Please try again.",
};

/**
 * Turn into an order (§9.6 From an enquiry): name, e-mail, phone ← the contact (no e-mail: empty, with its hint); date
 * ← the event date (empty if flexible); address ← the venue, a UK postcode at its end going to Postcode; what it is ←
 * in their words; allergy note ← dietary; serves empty. Everything else as on an empty form.
 */
export function orderFromEnquiry(e: {
  name: string;
  email: string | null;
  phone: string | null;
  answers: Partial<EnquiryAnswers>;
}): AddOrderForm {
  const a = e.answers;
  const venue = (a.venue ?? "").trim();
  const m = venue.match(/[,\s]*([A-Za-z]{1,2}\d[A-Za-z\d]?\s*\d[A-Za-z]{2})$/);
  const postcode = m && isUkPostcode(m[1]) ? normalisePostcode(m[1]) : "";
  // “Hopetoun House, South Queensferry EH30 9SL”: before a postcode, the last part is the town.
  const rest = (postcode ? venue.slice(0, m!.index) : venue).trim();
  const parts = rest.split(",").map((p) => p.trim());
  const town = postcode && parts.length > 1 ? parts.pop()! : "";
  const date =
    !a.flexible && a.date && /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : "";
  return {
    ...EMPTY_FORM,
    name: e.name.trim().slice(0, 80),
    email: e.email ?? "",
    phone: e.phone
      ? e.phone.startsWith("+")
        ? phoneForPeople(e.phone)
        : e.phone
      : "",
    date,
    // The new flow says how the cake goes and for how many: Collect opens Collection, its head count fills Serves
    // (Proposal 11.B8c; the old form's servings were a range, left for Linda).
    ...(isFlowAnswers(a) && a.handover === "collect"
      ? { handover: "collection" as const }
      : {}),
    ...(isFlowAnswers(a) && a.people ? { serves: String(a.people) } : {}),
    address: town ? parts.join(", ") : rest,
    town,
    postcode,
    // The new flow's sponge and filling go with the idea (Proposal 11.B8b).
    what: [(a.anything ?? "").trim(), isFlowAnswers(a) ? a.flavour.trim() : ""]
      .filter(Boolean)
      .join(" — ")
      .slice(0, 300),
    allergyNote: (a.dietary ?? [])
      .filter((d) => d !== "None")
      .join(", ")
      .slice(0, 400),
  };
}
