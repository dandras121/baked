// Delete this customer (§9.17, §10.10, §10.5) and Delete this enquiry (§9.10). The customer is everyone with the
// address. Orders stay for tax without the name, e-mail, phone, address, notes and inscriptions; enquiries,
// complaints, website messages, order messages and pictures go; the send log forgets the address; every token stops
// working; the hashed address stays suppressed so older consent never restarts marketing (§6.10).
import { randomBytes } from "node:crypto";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  DELETE_WORDS,
  DELETED_CUSTOMER,
  scrubHistory,
  type Blocker,
} from "@/lib/admin/delete-customer";
import type { Gateway } from "@/lib/payments";
import type { Snapshot } from "./payment-repo";
import { fileStore } from "@/lib/storage";
import type { connect } from "./client";
import { emailHash, recordConsent } from "./consent-repo";
import { customerEmail, same, type CustomerFrom } from "./customer-data-repo";
import { handToGiveBack } from "./hand-money-repo";
import { moneyByOrder } from "./money-repo";
import { withdrawPayLink } from "./pay-link-repo";
import {
  adminLog,
  complaints,
  contactMessages,
  deliveryAttempts,
  drafts,
  enquiries,
  mailSends,
  orderChanges,
  orderHistory,
  orderLines,
  orderMessages,
  orders,
  paymentLinks,
  refunds,
  uploads,
} from "./schema";

type Db = ReturnType<typeof connect>["db"];

const ENDED = ["completed", "cancelled", "refunded"];

/** Why the customer cannot be deleted yet (§9.17), or null: the first reason, in the order the spec lists them. */
export async function deleteBlocker(
  db: Db,
  email: string,
): Promise<Blocker | null> {
  const list = await db
    .select()
    .from(orders)
    .where(same(orders.email, email))
    .orderBy(orders.date);
  if (list.some((o) => !ENDED.includes(o.status))) return { kind: "upcoming" };
  const ids = list.map((o) => o.id);
  if (!ids.length) return null;
  const [open] = await db
    .select({ id: refunds.id })
    .from(refunds)
    .where(
      and(
        inArray(refunds.orderId, ids),
        inArray(refunds.status, ["pending", "failed"]),
      ),
    )
    .limit(1);
  if (open) return { kind: "refund" };
  for (const o of list) {
    const pence = await handToGiveBack(db, o);
    if (pence > 0) return { kind: "hand", pence };
  }
  const money = await moneyByOrder(db, ids);
  for (const o of list) {
    const due = o.status === "completed" ? money.get(o.id) : undefined;
    if (due && due.stillToPayPence > 0)
      return { kind: "due", number: o.number, pence: due.stillToPayPence };
  }
  return null;
}

/** For the buttons: the record's customer and why Delete is not offered yet (null = it is). */
export async function deleteState(db: Db, from: CustomerFrom) {
  const email = await customerEmail(db, from);
  if (!email) return null;
  return { blocked: await deleteBlocker(db, email) };
}

/** The reason line under Delete this customer, null when it is offered, undefined without an address. */
export async function deleteLine(db: Db, from: CustomerFrom) {
  const s = await deleteState(db, from);
  if (!s) return undefined;
  return s.blocked && DELETE_WORDS.blocked(s.blocked);
}

export type DeleteResult =
  { kind: "deleted" } | { kind: "blocked"; line: string } | { kind: "gone" };

/** Delete this customer: everything for the record's address, as §9.17 says; logged without the address. */
export async function deleteCustomer(
  db: Db,
  gw: Pick<Gateway, "cancel"> | null,
  from: CustomerFrom,
  by: { name: string },
  now = new Date(),
): Promise<DeleteResult> {
  const email = await customerEmail(db, from);
  if (!email) return { kind: "gone" };
  const blocker = await deleteBlocker(db, email);
  if (blocker) return { kind: "blocked", line: DELETE_WORDS.blocked(blocker) };

  const files: string[] = [];
  let orderIds: number[] = [];
  await db.transaction(async (tx) => {
    const list = await tx
      .select()
      .from(orders)
      .where(same(orders.email, email));
    const ids = list.map((o) => o.id);
    orderIds = ids;
    const enq = await tx
      .select({ id: enquiries.id })
      .from(enquiries)
      .where(same(enquiries.email, email));
    const cmp = await tx
      .select({ id: complaints.id })
      .from(complaints)
      .where(same(complaints.email, email));
    const none = sql`false`;
    const pictures = await tx
      .select({
        id: uploads.id,
        file: uploads.fileKey,
        thumb: uploads.thumbKey,
      })
      .from(uploads)
      .where(
        sql`${ids.length ? inArray(uploads.orderId, ids) : none}
          or ${
            enq.length
              ? inArray(
                  uploads.enquiryId,
                  enq.map((e) => e.id),
                )
              : none
          }
          or ${
            cmp.length
              ? inArray(
                  uploads.complaintId,
                  cmp.map((c) => c.id),
                )
              : none
          }`,
      );
    for (const p of pictures) files.push(p.file, p.thumb);
    if (pictures.length)
      await tx.delete(uploads).where(
        inArray(
          uploads.id,
          pictures.map((p) => p.id),
        ),
      );

    for (const o of list) {
      const snap = o.snapshot as Partial<Snapshot> | null;
      await tx
        .update(orders)
        .set({
          customerName: DELETED_CUSTOMER,
          email: "",
          phone: "",
          phoneE164: null,
          address: null,
          town: null,
          postcode: null,
          cakeFor: null,
          allergyNote: null,
          emailBouncedAt: null,
          marketingOptIn: false,
          // A new random status token: the old link shows D at once (§10.5).
          token: randomBytes(24).toString("base64url"),
          snapshot: snap?.lines
            ? {
                ...snap,
                lines: snap.lines.map((l) => ({
                  ...l,
                  message: l.message === null ? null : "",
                  answers: undefined,
                })),
              }
            : snap,
          version: o.version + 1,
          changedBy: `member:${by.name}`,
          changedAt: now,
        })
        .where(eq(orders.id, o.id));
    }
    if (ids.length) {
      await tx
        .update(orderLines)
        .set({
          message: sql`case when ${orderLines.message} is null then null else '' end`,
          answers: null,
        })
        .where(inArray(orderLines.orderId, ids));
      await tx
        .update(orderChanges)
        .set({ changes: [], payload: null })
        .where(inArray(orderChanges.orderId, ids));
      await tx.delete(orderMessages).where(inArray(orderMessages.orderId, ids));
      for (const h of await tx
        .select()
        .from(orderHistory)
        .where(inArray(orderHistory.orderId, ids))) {
        const what = scrubHistory(h.what);
        if (what !== h.what)
          await tx
            .update(orderHistory)
            .set({ what })
            .where(eq(orderHistory.id, h.id));
      }
      await tx.insert(orderHistory).values(
        ids.map((orderId) => ({
          orderId,
          at: now,
          byName: by.name,
          what: DELETE_WORDS.history,
        })),
      );
      // Delivery links show their closed result (§10.5): nothing can be chosen any more.
      await tx
        .update(deliveryAttempts)
        .set({ sortedBy: "deleted" })
        .where(
          and(
            inArray(deliveryAttempts.orderId, ids),
            isNull(deliveryAttempts.sortedBy),
          ),
        );
      const draftIds = list.map((o) => o.draftId).filter((d) => d !== null);
      if (draftIds.length)
        await tx
          .update(drafts)
          .set({
            customerName: null,
            email: null,
            phone: null,
            address: null,
            town: null,
            postcode: null,
            cakeFor: null,
            allergyNote: null,
          })
          .where(inArray(drafts.id, draftIds));
    }
    if (enq.length)
      await tx.delete(enquiries).where(
        inArray(
          enquiries.id,
          enq.map((e) => e.id),
        ),
      );
    if (cmp.length)
      await tx.delete(complaints).where(
        inArray(
          complaints.id,
          cmp.map((c) => c.id),
        ),
      );
    await tx.delete(contactMessages).where(same(contactMessages.email, email));
    // The send log keeps that an e-mail went, not to whom or what it said (§9.17); nothing queued goes out.
    await tx
      .update(mailSends)
      .set({
        status: sql`case when ${mailSends.status} = 'queued' then 'failed' else ${mailSends.status} end`,
        lastError: sql`case when ${mailSends.status} = 'queued' then 'The customer was deleted' else ${mailSends.lastError} end`,
        to: DELETED_CUSTOMER,
        data: {},
        subject: null,
        html: null,
        text: null,
      })
      .where(same(mailSends.to, email));
    const ref = Object.values(from)[0] as string;
    await tx.insert(adminLog).values({
      at: now,
      byName: by.name,
      area: "customers",
      what: `Deleted the customer of ${ref}`,
    });
  });

  // Payment links stop at once; their PaymentIntents are cancelled (§10.5).
  const open = orderIds.length
    ? await db
        .select({ id: paymentLinks.id })
        .from(paymentLinks)
        .where(
          and(
            inArray(paymentLinks.orderId, orderIds),
            eq(paymentLinks.status, "open"),
          ),
        )
    : [];
  for (const l of open) await withdrawPayLink(db, gw, l.id);
  const hash = emailHash(email);
  await recordConsent(db, hash, "yearly", "out", "deleted", null, now);
  await recordConsent(db, hash, "thanks", "out", "deleted", null, now);
  if (files.length) await fileStore(db).remove(files);
  return { kind: "deleted" };
}

/** Delete this enquiry (an enquiry without an e-mail, §9.10): the enquiry and its pictures; logged. */
export async function deleteEnquiry(
  db: Db,
  reference: string,
  by: { name: string },
  now = new Date(),
) {
  const [e] = await db
    .select({ id: enquiries.id })
    .from(enquiries)
    .where(eq(enquiries.reference, reference));
  if (!e) return false;
  const pictures = await db
    .select({ file: uploads.fileKey, thumb: uploads.thumbKey })
    .from(uploads)
    .where(eq(uploads.enquiryId, e.id));
  await db.delete(enquiries).where(eq(enquiries.id, e.id));
  await db.insert(adminLog).values({
    at: now,
    byName: by.name,
    area: "customers",
    what: `Deleted the enquiry ${reference}`,
  });
  const files = pictures.flatMap((p) => [p.file, p.thumb]);
  if (files.length) await fileStore(db).remove(files);
  return true;
}
