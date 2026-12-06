// Settings → Emails · THE LAST 30 DAYS (§9.16): the send log, newest first, and Send again.
import { DELETED_CUSTOMER } from "@/lib/admin/delete-customer";
import { and, desc, eq, gte, inArray, lte, notLike } from "drizzle-orm";
import {
  HIDDEN_KEYS,
  LOG_DAYS,
  TEMPLATE_NUMBER,
  againKey,
  canFixAndSend,
  canSendAgain,
  emailName,
  resultOf,
  whenLabel,
  type AgainFacts,
  type LogResult,
} from "@/lib/admin/email-log";
import { londonDate } from "@/lib/london-time";
import type { Transport } from "@/lib/mail/transport";
import type { connect } from "./client";
import { emailHash, thanksAllowed, yearlyOptedIn } from "./consent-repo";
import { processMail, queueMail } from "./mail-repo";
import { payLinkState } from "./pay-link-repo";
import {
  complaints,
  deliveryAttempts,
  enquiries,
  mailSends,
  orders,
  paymentLinks,
  teamMembers,
} from "./schema";

type Db = ReturnType<typeof connect>["db"];
type Send = typeof mailSends.$inferSelect;

export type LogRow = {
  id: number;
  who: string;
  email: string;
  when: string;
  result: LogResult;
  canAgain: boolean;
  /** Bounced, and Fix and send may correct the address and send it (§9.16). */
  canFix: boolean;
  /** The address it went to (Fix and send opens it). */
  to: string;
  /** Where Fix and send saves the address. */
  fixOn: "order" | "enquiry";
};

/** What a key says it is about: `order:{id}:…`, `pay:{link}`, `enquiry:{ref}:6`, `complaint:{ref}:17`, `daily:{to}:…`. */
export function aboutOf(key: string): {
  order?: number;
  num?: string;
  ver?: string;
  pay?: number;
  enquiry?: string;
  complaint?: string;
} {
  const [kind, ref, num, ver] = key.split(":");
  if (kind === "order") return { order: Number(ref), num, ver };
  if (kind === "pay") return { pay: Number(ref) };
  if (kind === "enquiry") return { enquiry: ref };
  if (kind === "complaint") return { complaint: ref };
  return {};
}

const ids = (xs: (number | undefined)[]) => [
  ...new Set(xs.filter((x): x is number => Number.isFinite(x))),
];

/** Gathers names and Send again facts for some sends in a few queries. */
async function describe(db: Db, sends: Send[], now: Date): Promise<LogRow[]> {
  const about = sends.map((s) => aboutOf(s.key));
  const links = ids(about.map((a) => a.pay));
  const linkRows = links.length
    ? await db
        .select({
          id: paymentLinks.id,
          orderId: paymentLinks.orderId,
          status: paymentLinks.status,
          sentOn: paymentLinks.sentOn,
        })
        .from(paymentLinks)
        .where(inArray(paymentLinks.id, links))
    : [];
  const linkBy = new Map(linkRows.map((l) => [l.id, l]));
  const orderIds = ids([
    ...about.map((a) => a.order),
    ...linkRows.map((l) => l.orderId),
  ]);
  const orderRows = orderIds.length
    ? await db
        .select({
          id: orders.id,
          name: orders.customerName,
          status: orders.status,
          date: orders.date,
          kind: orders.kind,
          customerEmails: orders.customerEmails,
          bounced: orders.emailBouncedAt,
        })
        .from(orders)
        .where(inArray(orders.id, orderIds))
    : [];
  const orderBy = new Map(orderRows.map((o) => [o.id, o]));
  const refs = (k: "enquiry" | "complaint") => [
    ...new Set(about.flatMap((a) => (a[k] ? [a[k]] : []))),
  ];
  const [enq, comp, team, attempts] = await Promise.all([
    refs("enquiry").length
      ? db
          .select({
            ref: enquiries.reference,
            name: enquiries.name,
            bounced: enquiries.emailBouncedAt,
          })
          .from(enquiries)
          .where(inArray(enquiries.reference, refs("enquiry")))
      : [],
    refs("complaint").length
      ? db
          .select({ ref: complaints.reference, name: complaints.name })
          .from(complaints)
          .where(inArray(complaints.reference, refs("complaint")))
      : [],
    db
      .select({ name: teamMembers.name, email: teamMembers.email })
      .from(teamMembers),
    orderIds.length
      ? db
          .select({
            orderId: deliveryAttempts.orderId,
            attempt: deliveryAttempts.attempt,
            recordedOn: deliveryAttempts.recordedOn,
          })
          .from(deliveryAttempts)
          .where(inArray(deliveryAttempts.orderId, orderIds))
      : [],
  ]);
  const enqBy = new Map(enq.map((e) => [e.ref, e.name]));
  const enqFlagged = new Set(enq.filter((e) => e.bounced).map((e) => e.ref));
  const compBy = new Map(comp.map((c) => [c.ref, c.name]));
  const teamBy = new Map(team.map((t) => [t.email.toLowerCase(), t.name]));
  const today = londonDate(now);
  const out: LogRow[] = [];
  for (const [i, s] of sends.entries()) {
    const a = about[i];
    const data = (s.data ?? {}) as Record<string, unknown>;
    const number = TEMPLATE_NUMBER[s.template] ?? null;
    const link = a.pay ? linkBy.get(a.pay) : undefined;
    const orderId = a.order ?? link?.orderId;
    const o = orderId ? orderBy.get(orderId) : undefined;
    const who =
      (s.template !== "alert" &&
        (o?.name ??
          (a.enquiry && enqBy.get(a.enquiry)) ??
          (a.complaint && compBy.get(a.complaint)) ??
          (number === "4" ? teamBy.get(s.to.toLowerCase()) : undefined))) ||
      s.to;
    let listOpen: boolean | null = null;
    if (number === "5" || number === "18") {
      const hash = emailHash(s.to);
      listOpen =
        number === "5"
          ? await yearlyOptedIn(db, hash)
          : await thanksAllowed(db, hash);
    }
    const facts: AgainFacts = {
      number,
      status: s.status,
      order: o
        ? {
            status: o.status,
            date: String(o.date),
            kind: o.kind,
            customerEmails: o.customerEmails,
          }
        : null,
      orderGone: Boolean(orderId && !o),
      attemptRecordedOn:
        number === "13" && a.order
          ? ((attempts.find(
              (t) => t.orderId === a.order && String(t.attempt) === a.ver,
            )?.recordedOn as string | null) ?? null)
          : null,
      payOpen:
        link && o
          ? payLinkState(link, { status: o.status, date: o.date }, today) ===
            "open"
          : null,
      listOpen,
    };
    out.push({
      id: s.id,
      who,
      email: emailName(s.template, data, s.key),
      when: whenLabel(s.sentAt ?? s.createdAt, now),
      result: resultOf(s.status),
      // A deleted customer's e-mails (§9.17): the address is gone, so nothing can be sent again.
      canAgain: s.to !== DELETED_CUSTOMER && canSendAgain(facts, now),
      canFix:
        s.to !== DELETED_CUSTOMER &&
        canFixAndSend(
          {
            ...facts,
            flagged: o
              ? Boolean(o.bounced)
              : Boolean(a.enquiry && enqFlagged.has(a.enquiry)),
          },
          now,
        ),
      to: s.to,
      fixOn: o ? "order" : "enquiry",
    });
  }
  return out;
}

/** From 30 days ago until now (a /dev “Play a morning” queues at a later moment; it is not shown before then). */
const shown = (since: Date, now: Date) =>
  and(
    gte(mailSends.createdAt, since),
    lte(mailSends.createdAt, now),
    ...HIDDEN_KEYS.map((k) => notLike(mailSends.key, k)),
  );

/** The last 30 days, newest first (at most 1,000 rows; the screen shows 25 at a time). */
export async function readLog(db: Db, now = new Date()): Promise<LogRow[]> {
  const since = new Date(now.getTime() - LOG_DAYS * 86_400_000);
  const sends = await db
    .select()
    .from(mailSends)
    .where(shown(since, now))
    .orderBy(desc(mailSends.createdAt), desc(mailSends.id))
    .limit(1000);
  return describe(db, sends, now);
}

/** One send of the log (the last 30 days, not hidden) with how it reads there; null when it is not in the log. */
export async function logSend(db: Db, id: number, now = new Date()) {
  const since = new Date(now.getTime() - LOG_DAYS * 86_400_000);
  const [s] = await db
    .select()
    .from(mailSends)
    .where(and(eq(mailSends.id, id), shown(since, now)));
  if (!s) return null;
  const [row] = await describe(db, [s], now);
  return { send: s, row };
}

/**
 * Send again (§9.16, §8.4): the same e-mail to the same address, rendered again from what it was sent with (the stored
 * event for 8, 12, 13 and 15; the order's snapshot and kept facts for 1; today's data for the others). A manual send:
 * its own key, so the never-twice key does not stop it. “gone” when it may not be sent again (any more).
 */
export async function sendAgain(
  db: Db,
  transport: Transport,
  origin: string,
  id: number,
  now = new Date(),
): Promise<"sent" | "failed" | "gone"> {
  const found = await logSend(db, id, now);
  if (!found?.row.canAgain) return "gone";
  return resend(db, transport, origin, found.send, found.send.to, now);
}

/** Queues a send's e-mail again under its own key (a manual send), to `to`, and sends what is due. */
export async function resend(
  db: Db,
  transport: Transport,
  origin: string,
  s: Send,
  to: string,
  now: Date,
): Promise<"sent" | "failed" | "gone"> {
  const key = againKey(s.key, now);
  const q = await queueMail(
    db,
    {
      key,
      template: s.template,
      data: s.data as Record<string, unknown>,
      to,
      replyTo: s.replyTo,
      stream: s.stream === "broadcast" ? "broadcast" : "transactional",
    },
    now,
  );
  if (q === "skipped") return "gone";
  await processMail(db, transport, origin, now);
  const [after] = await db
    .select({ status: mailSends.status })
    .from(mailSends)
    .where(eq(mailSends.key, key));
  return after?.status === "sent" ? "sent" : "failed";
}
