// Settings → Emails · THE LAST 30 DAYS (§9.16, §8.4 Logging and Send again): which sends the log shows, how each row
// reads, and when Send again is offered. Pure.
import {
  addDays,
  formatAdminTime,
  londonDate,
  type CalendarDate,
} from "@/lib/london-time";
import { ALERT_TITLES, type AlertKind } from "@/lib/mail/alerts";
import { EMAIL_ROWS } from "./emails";

export const LOG_DAYS = 30;
export const LOG_PAGE = 25;

/** The e-mail number of a template (§8.1); alerts and e-mail 4 are Linda's or the team's. */
export const TEMPLATE_NUMBER: Record<string, string> = {
  "order-confirmed": "1",
  "two-days-before": "2",
  "on-the-day": "3",
  "collection-day": "3b",
  "daily-list": "4",
  "year-later": "5",
  "enquiry-received": "6",
  cancelled: "8",
  "change-saved": "12",
  "missed-you": "13",
  "pay-link": "15",
  "order-link": "16",
  "complaint-received": "17",
  "thank-you": "18",
};

const OTHER_NAMES: Record<string, string> = {
  "16": "Your order link",
  "17": "Complaint received",
};

/** Sends the log never shows: sign-in codes (§8.4), the tests of Send me a test and the /dev samples. */
export const HIDDEN_KEYS = ["sign-in:%", "test:%", "dev-sample:%"];

/** A Send again's key: the first send's, so it stays tied to its order; one per 10 seconds (double taps, §8.4). */
export const againKey = (key: string, now: Date) =>
  `${key}:again:${Math.floor(now.getTime() / 10_000)}`;
export const isAgain = (key: string) => key.includes(":again:");

/** WHICH EMAIL: the Emails row's name, e-mail 16 / 17's, or the alert's title; “(sent again)” after a Send again. */
export function emailName(
  template: string,
  data: Record<string, unknown>,
  key: string,
): string {
  const n = TEMPLATE_NUMBER[template];
  const base = n
    ? (EMAIL_ROWS.find((r) => r.id === n)?.name ?? OTHER_NAMES[n] ?? template)
    : template === "alert"
      ? (ALERT_TITLES[String(data.kind) as AlertKind] ?? "To you")
      : template;
  return isAgain(key) ? `${base} (sent again)` : base;
}

export type LogResult = "Queued" | "Sent" | "Delivered" | "Bounced" | "Failed";

/** RESULT (§9.16). Delivered and Bounced come from the mail provider's answers (9.7d). */
export function resultOf(status: string): LogResult {
  if (status === "queued") return "Queued";
  if (status === "sent") return "Sent";
  if (status === "delivered") return "Delivered";
  if (status === "bounced") return "Bounced";
  return "Failed";
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** WHEN: “31 Aug · 14:12”, London; the year only when it is not this year (§8.4 Dates). */
export function whenLabel(at: Date, now: Date) {
  const d = londonDate(at);
  const [y, m, day] = d.split("-").map(Number);
  const year = y === Number(londonDate(now).slice(0, 4)) ? "" : ` ${y}`;
  return `${day} ${MONTHS[m - 1]}${year} · ${formatAdminTime(at)}`;
}

/** What Send again needs to know about a row (gathered by the repo). */
export type AgainFacts = {
  number: string | null;
  status: string;
  /** The order the e-mail is about (from its key or its payment link), or null. */
  order: {
    status: string;
    date: CalendarDate;
    kind: string;
    customerEmails: boolean;
  } | null;
  /** Its key names an order that no longer exists (deleted, §10.10). */
  orderGone: boolean;
  /** E-mail 13: the day its delivery link was recorded (it closes at 23:59 that day). */
  attemptRecordedOn: CalendarDate | null;
  /** E-mail 15: its payment link is open. */
  payOpen: boolean | null;
  /** E-mails 5 and 18: the address has not stopped them (§6.10, §8.1). */
  listOpen: boolean | null;
};

/** E-mails a manual order with customer e-mails Off never gets (§8.2). */
const OFF_FOR_MANUAL = new Set(["2", "3", "3b", "12", "13", "18"]);

/**
 * Send again (§9.16, §8.4): customer e-mails only, once they have been tried; on a cancelled or refunded order only 8
 * and 16; hidden for 2 after D-2, 3 / 3b after the date, 13 once its link closed, 15 when its link is not open, 5 (and
 * 18) when the address stopped them, and on a manual order with its customer e-mails Off for the e-mails it never gets.
 */
export function canSendAgain(f: AgainFacts, now: Date): boolean {
  const n = f.number;
  if (!n || n === "4") return false;
  // A bounced e-mail goes again only through Fix and send (§9.16).
  if (f.status === "queued" || f.status === "bounced" || f.orderGone)
    return false;
  const today = londonDate(now);
  const o = f.order;
  if (o && (o.status === "cancelled" || o.status === "refunded"))
    return n === "8" || n === "16";
  if (n === "5" && o?.kind === "manual") return false;
  if (o?.kind === "manual" && !o.customerEmails && OFF_FOR_MANUAL.has(n))
    return false;
  if (n === "2") return !!o && today <= addDays(o.date, -2);
  if (n === "3" || n === "3b") return !!o && today <= o.date;
  if (n === "13") return !!f.attemptRecordedOn && today <= f.attemptRecordedOn;
  if (n === "15") return f.payOpen === true;
  if (n === "5" || n === "18") return f.listOpen === true;
  return true;
}

/**
 * Fix and send (§9.16, §8.4): a bounced customer e-mail whose order or enquiry still says “E-mail bounced” (once
 * fixed, the flag is gone and so is the button), and which could otherwise be sent again today (Send again's rules).
 */
export function canFixAndSend(
  f: AgainFacts & { flagged: boolean },
  now: Date,
): boolean {
  return (
    f.status === "bounced" &&
    f.flagged &&
    canSendAgain({ ...f, status: "sent" }, now)
  );
}

/** The confirm (§9.16): “Send “Order confirmed” to Mairi again?” — the first name, or the address. */
export function againQuestion(name: string, who: string) {
  const first = who.includes("@") ? who : (who.trim().split(/\s+/)[0] ?? who);
  return `Send “${name.replace(/ \(sent again\)$/, "")}” to ${first} again?`;
}
