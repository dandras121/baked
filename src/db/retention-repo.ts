// The retention clean-ups of the daily 03:00 jobs (§10.10, §12): each returns how many records it changed.
import {
  type SQL,
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  like,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { scrubHistory } from "@/lib/admin/delete-customer";
import { addDays, londonDate } from "@/lib/london-time";
import { RETENTION } from "@/lib/retention";
import { fileStore } from "@/lib/storage";
import type { connect } from "./client";
import {
  adminSessions,
  complaints,
  drafts,
  enquiries,
  linkChecks,
  mailSends,
  orderHistory,
  orders,
  signInCodes,
  teamMembers,
  uploads,
} from "./schema";

type Db = ReturnType<typeof connect>["db"];
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (now: Date, days: number) =>
  new Date(now.getTime() - days * DAY);
const monthsAgo = (now: Date, months: number) => {
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d;
};

/** The pictures of these records, deleted with them: their files leave the store once the rows are gone. */
async function pictureFiles(
  tx: Db | Tx,
  where: SQL | undefined,
): Promise<string[]> {
  const rows = await tx
    .select({ file: uploads.fileKey, thumb: uploads.thumbKey })
    .from(uploads)
    .where(where);
  return rows.flatMap((r) => [r.file, r.thumb]);
}

/**
 * Allergy notes and dietary answers (§10.10): cleared 90 days after the order's last handover date (a redelivery or
 * a collection day after a missed delivery counts), and not before 90 days after a complaint about the order. The
 * order keeps the consent and reads “Cleared after 90 days”; the draft's copy, an ordered enquiry's dietary answers and
 * the note in the order's change history go as well.
 */
export async function clearAllergyNotes(db: Db, now = new Date()) {
  const last = addDays(londonDate(now), -RETENTION.allergyDays);
  const complaintSince = daysAgo(now, RETENTION.allergyDays);
  const due = await db
    .select({ id: orders.id, draftId: orders.draftId })
    .from(orders)
    .where(
      and(
        isNull(orders.allergyClearedAt),
        or(
          isNotNull(orders.allergyNote),
          sql`exists (select 1 from ${enquiries} e where e.order_id = ${orders.id} and e.answers ? 'dietary')`,
        ),
        sql`greatest(${orders.date}, (select max(greatest(a.day, a.collect_day)) from delivery_attempts a where a.order_id = ${orders.id})) <= ${last}`,
        sql`not exists (select 1 from ${complaints} c where c.order_id = ${orders.id} and c.created_at > ${complaintSince.toISOString()}::timestamptz)`,
      ),
    );
  if (!due.length) return 0;
  const ids = due.map((o) => o.id);
  await db.transaction(async (tx) => {
    await tx
      .update(orders)
      .set({ allergyNote: null, allergyClearedAt: now })
      .where(inArray(orders.id, ids));
    const draftIds = due.map((o) => o.draftId).filter((d) => d !== null);
    if (draftIds.length)
      await tx
        .update(drafts)
        .set({ allergyNote: null })
        .where(inArray(drafts.id, draftIds));
    await tx
      .update(enquiries)
      .set({ answers: sql`${enquiries.answers} - 'dietary' - 'notes'` })
      .where(inArray(enquiries.orderId, ids));
    for (const h of await tx
      .select()
      .from(orderHistory)
      .where(
        and(
          inArray(orderHistory.orderId, ids),
          like(orderHistory.what, "%Allergy note%"),
        ),
      )) {
      const what = scrubHistory(h.what);
      if (what !== h.what)
        await tx
          .update(orderHistory)
          .set({ what })
          .where(eq(orderHistory.id, h.id));
    }
  });
  return ids.length;
}

/** Drafts given up (§12 “abandoned records”): deleted 30 days after their last activity, with their lines. */
export async function deleteAbandonedDrafts(db: Db, now = new Date()) {
  const rows = await db
    .delete(drafts)
    .where(
      and(
        eq(drafts.status, "abandoned"),
        lt(drafts.lastActivityAt, daysAgo(now, RETENTION.abandonedDays)),
      ),
    )
    .returning({ id: drafts.id });
  return rows.length;
}

/**
 * Enquiries (§10.10): those that did not become an order 12 months after sending, possible spam after 30 days —
 * with their pictures. Ordered ones stay with their order.
 */
export async function deleteOldEnquiries(db: Db, now = new Date()) {
  const where = and(
    isNull(enquiries.orderId),
    or(
      lt(enquiries.createdAt, monthsAgo(now, RETENTION.enquiryMonths)),
      and(
        eq(enquiries.status, "spam"),
        lt(enquiries.createdAt, daysAgo(now, RETENTION.spamDays)),
      ),
    ),
  );
  const ids = (
    await db.select({ id: enquiries.id }).from(enquiries).where(where)
  ).map((e) => e.id);
  if (!ids.length) return 0;
  const files = await pictureFiles(db, inArray(uploads.enquiryId, ids));
  await db.delete(enquiries).where(inArray(enquiries.id, ids));
  if (files.length) await fileStore(db).remove(files);
  return ids.length;
}

/**
 * Complaints (§10.10): possible spam after 30 days; without a matched order 6 years after sending (a matched one goes
 * with its order) — with their pictures.
 */
export async function deleteOldComplaints(db: Db, now = new Date()) {
  const where = or(
    and(
      eq(complaints.status, "spam"),
      lt(complaints.createdAt, daysAgo(now, RETENTION.spamDays)),
    ),
    and(
      isNull(complaints.orderId),
      lt(complaints.createdAt, monthsAgo(now, RETENTION.years * 12)),
    ),
  );
  const ids = (
    await db.select({ id: complaints.id }).from(complaints).where(where)
  ).map((c) => c.id);
  if (!ids.length) return 0;
  const files = await pictureFiles(db, inArray(uploads.complaintId, ids));
  await db.delete(complaints).where(inArray(complaints.id, ids));
  if (files.length) await fileStore(db).remove(files);
  return ids.length;
}

/**
 * Orders (§10.10, tax law): deleted 6 years after their date, with everything kept with them — lines, changes,
 * messages, payment links, refunds, history, the enquiry it came from, its complaints, its draft and all their pictures.
 */
export async function deleteOldOrders(db: Db, now = new Date()) {
  // Postgres counts the years (29 February → 28 February).
  const due = await db
    .select({ id: orders.id, draftId: orders.draftId })
    .from(orders)
    .where(
      sql`${orders.date} < (${londonDate(now)}::date - make_interval(years => ${RETENTION.years}))`,
    );
  if (!due.length) return 0;
  const ids = due.map((o) => o.id);
  const files: string[] = [];
  await db.transaction(async (tx) => {
    const enq = (
      await tx
        .select({ id: enquiries.id })
        .from(enquiries)
        .where(inArray(enquiries.orderId, ids))
    ).map((e) => e.id);
    const cmp = (
      await tx
        .select({ id: complaints.id })
        .from(complaints)
        .where(inArray(complaints.orderId, ids))
    ).map((c) => c.id);
    files.push(
      ...(await pictureFiles(
        tx,
        or(
          inArray(uploads.orderId, ids),
          enq.length ? inArray(uploads.enquiryId, enq) : undefined,
          cmp.length ? inArray(uploads.complaintId, cmp) : undefined,
        ),
      )),
    );
    if (enq.length)
      await tx.delete(enquiries).where(inArray(enquiries.id, enq));
    if (cmp.length)
      await tx.delete(complaints).where(inArray(complaints.id, cmp));
    await tx.delete(orders).where(inArray(orders.id, ids));
    const draftIds = due.map((o) => o.draftId).filter((d) => d !== null);
    if (draftIds.length)
      await tx.delete(drafts).where(inArray(drafts.id, draftIds));
  });
  if (files.length) await fileStore(db).remove(files);
  return ids.length;
}

/** A send-log key that belongs to an order, enquiry or complaint still kept (its never-twice key stays, §8.4). */
const ownerKept = sql`(
  (${mailSends.key} ~ '^order:[0-9]+:' and exists (select 1 from orders o where o.id = split_part(${mailSends.key}, ':', 2)::int))
  or (${mailSends.key} like 'enquiry:%' and exists (select 1 from enquiries e where e.reference = split_part(${mailSends.key}, ':', 2)))
  or (${mailSends.key} like 'complaint:%' and exists (select 1 from complaints c where c.reference = split_part(${mailSends.key}, ':', 2)))
)`;

/**
 * The e-mail send log (§10.10, §8.4): after 30 days an entry goes; one whose never-twice key belongs to a kept order,
 * enquiry or complaint stays as its key and status only — the address, data and the e-mail itself are emptied.
 */
export async function pruneSendLog(db: Db, now = new Date()) {
  const old = lt(mailSends.createdAt, daysAgo(now, RETENTION.sendLogDays));
  const gone = await db
    .delete(mailSends)
    .where(and(old, sql`not ${ownerKept}`))
    .returning({ id: mailSends.id });
  const emptied = await db
    .update(mailSends)
    .set({
      to: "",
      replyTo: null,
      data: {},
      subject: null,
      html: null,
      text: null,
    })
    .where(and(old, ne(mailSends.to, "")))
    .returning({ id: mailSends.id });
  return gone.length + emptied.length;
}

/** Counters and spent sign-in records (§10.9 limits, §9.2): status-check counts a day old, codes and sessions ended. */
export async function purgeSpentRecords(db: Db, now = new Date()) {
  const dayAgo = daysAgo(now, 1);
  const checks = await db
    .delete(linkChecks)
    .where(lt(linkChecks.at, dayAgo))
    .returning({ id: linkChecks.id });
  const codes = await db
    .delete(signInCodes)
    .where(lt(signInCodes.expiresAt, dayAgo))
    .returning({ id: signInCodes.id });
  const sessions = await db
    .delete(adminSessions)
    .where(lt(adminSessions.expiresAt, dayAgo))
    .returning({ id: adminSessions.idHash });
  return checks.length + codes.length + sessions.length;
}

/**
 * A team invite nobody used (§9.15; Bohoka 2026-12-10 „A”): the invited row goes 30 days after its link ran out, with
 * the name and e-mail address it held. Its invite e-mails leave the send log by the send-log rule.
 */
export async function deleteExpiredInvites(db: Db, now = new Date()) {
  const gone = await db
    .delete(teamMembers)
    .where(
      and(
        eq(teamMembers.status, "invited"),
        lt(
          teamMembers.inviteExpiresAt,
          daysAgo(now, RETENTION.expiredInviteDays),
        ),
      ),
    )
    .returning({ id: teamMembers.id });
  return gone.length;
}
