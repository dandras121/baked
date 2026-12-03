// Complaints in the admin (§9.10 Complaints, §7.5; list 1801:13318, complaint 1801:13365) and the stored website
// message (§8.3, /admin/messages/[id]) — read-only pages, Owner only.
import { dayMonth } from "@/lib/admin/enquiries";
import {
  formatAdminTime,
  formatLongDate,
  londonDate,
  type CalendarDate,
} from "@/lib/london-time";

export const COMPLAINT_WORDS = {
  link: (n: number) => `Complaints (${n})`,
  listEyebrow: (n: number) => `Enquiries · Complaints (${n})`,
  title: "Complaints",
  intro: "Newest first; a row opens the complaint.",
  empty: "No complaints yet.",
  eyebrow: "Complaint · read-only",
  spam: "Possible spam",
  spamNote:
    "This came in as possible spam: a field people cannot see was filled in. Nothing was sent to you or to them. It is deleted 30 days after it was sent.",
  noOrder: "No order",
  notMatched: (typed: string) =>
    `${typed} — no order with this number and e-mail address`,
  wrong: "What’s wrong",
  help: "What would help",
  notChosen: "Not chosen",
  back: "‹ Back to complaints",
  messageEyebrow: "Website message · read-only",
  messageKept:
    "Kept here for 30 days after it was sent; the e-mail stays in your mailbox.",
  backToEnquiries: "‹ Back to enquiries",
} as const;

/** The right-hand side of a complaint row: “BBL-2026-0147 · 14 Sep” or “No order · 2 Sep” (1801:13318). */
export function complaintRowSide(
  order: string | null,
  typed: string | null,
  at: Date,
  today: CalendarDate,
) {
  const day = dayMonth(londonDate(at), today).replace(
    /^(\d+) (\w{3})\w*/,
    "$1 $2",
  );
  return `${order ?? typed ?? COMPLAINT_WORDS.noOrder} · ${day}`;
}

/** “Monday 14 September, 18:42” (1801:13365) — the year only when it is not this year. */
export function sentLine(at: Date, today: CalendarDate) {
  return `${formatLongDate(londonDate(at), today)}, ${formatAdminTime(at)}`;
}
