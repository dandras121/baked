// The repeating clean-ups of §12. Whether a link, a change or a draft is still valid is always decided when it is
// read (§10.5, §9.7, §10.2); these jobs only tidy up after it: they stop the PaymentIntents nobody can pay any more,
// and mark idle drafts `abandoned`.
import {
  and,
  eq,
  inArray,
  isNotNull,
  lt,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { Gateway } from "@/lib/payments";
import { londonDate } from "@/lib/london-time";
import type { connect } from "./client";
import { DRAFT_IDLE_MS } from "./draft-repo";
import {
  closedIntents,
  deliveryAttempts,
  drafts,
  orderChanges,
  orders,
  paymentLinks,
} from "./schema";

type Db = ReturnType<typeof connect>["db"];

const notClosed = (column: AnyPgColumn) =>
  notExists(
    sql`(select 1 from ${closedIntents} where ${closedIntents.paymentIntentId} = ${column})`,
  );

/**
 * The PaymentIntents of every link kind that can no longer be paid (§12, every 15 minutes), not yet cancelled:
 * - payment links withdrawn, of a cancelled or refunded order, or past 23:59 on the 30th day after the order's
 *   date or after the day sent, whichever is later (§10.5); a waiting change's link after 23:59 on the order's
 *   date (§9.7);
 * - customer size-ups still unpaid once the change window has closed (23:59 two days before the date, §10.1), or
 *   dropped;
 * - redelivery fees still unpaid once the customer chose Collect or Linda closed the choices (§6.8, §9.5).
 */
export async function deadIntents(db: Db, now = new Date()): Promise<string[]> {
  const today = londonDate(now);
  const links = await db
    .select({ id: paymentLinks.paymentIntentId })
    .from(paymentLinks)
    .innerJoin(orders, eq(orders.id, paymentLinks.orderId))
    .where(
      and(
        isNotNull(paymentLinks.paymentIntentId),
        sql`${paymentLinks.status} <> 'paid'`,
        or(
          eq(paymentLinks.status, "withdrawn"),
          inArray(orders.status, ["cancelled", "refunded"]),
          sql`greatest(${orders.date}, ${paymentLinks.sentOn}) + 30 < ${today}::date`,
          and(
            isNotNull(paymentLinks.changeId),
            sql`${orders.date} < ${today}::date`,
          ),
        ),
        notClosed(paymentLinks.paymentIntentId),
      ),
    );
  const changes = await db
    .select({ id: orderChanges.paymentIntentId })
    .from(orderChanges)
    .innerJoin(orders, eq(orders.id, orderChanges.orderId))
    .where(
      and(
        isNotNull(orderChanges.paymentIntentId),
        eq(orderChanges.paidPence, 0),
        or(
          eq(orderChanges.status, "dropped"),
          and(
            eq(orderChanges.status, "pending"),
            sql`${orders.date} - 2 < ${today}::date`,
          ),
        ),
        notClosed(orderChanges.paymentIntentId),
      ),
    );
  const fees = await db
    .select({ id: deliveryAttempts.paymentIntentId })
    .from(deliveryAttempts)
    .where(
      and(
        isNotNull(deliveryAttempts.paymentIntentId),
        eq(deliveryAttempts.feePaidPence, 0),
        or(
          eq(deliveryAttempts.choice, "collect"),
          isNotNull(deliveryAttempts.sortedBy),
        ),
        notClosed(deliveryAttempts.paymentIntentId),
      ),
    );
  return [...links, ...changes, ...fees].map((r) => r.id!);
}

/** Cancels each dead PaymentIntent once (an already paid or cancelled one is left alone by the gateway). */
export async function closeDeadIntents(
  db: Db,
  gw: Pick<Gateway, "cancel">,
  now = new Date(),
): Promise<number> {
  let n = 0;
  for (const id of await deadIntents(db, now)) {
    await gw.cancel(id);
    await db
      .insert(closedIntents)
      .values({ paymentIntentId: id, closedAt: now })
      .onConflictDoNothing();
    n++;
  }
  return n;
}

/**
 * Every hour (§12): drafts with 24 hours without activity become `abandoned` and their PaymentIntent is cancelled.
 * A draft being paid is included: if its payment did succeed after all, cancelling does nothing and the
 * reconciliation still confirms it (also from `abandoned`, §5.5).
 */
export async function abandonIdleDrafts(
  db: Db,
  gw: Pick<Gateway, "cancel"> | null,
  now = new Date(),
): Promise<number> {
  const idle = await db
    .select({ id: drafts.id, intent: drafts.paymentIntentId })
    .from(drafts)
    .where(
      and(
        inArray(drafts.status, ["draft", "pending"]),
        lt(drafts.lastActivityAt, new Date(now.getTime() - DRAFT_IDLE_MS)),
      ),
    );
  let n = 0;
  for (const d of idle) {
    if (d.intent && gw) await gw.cancel(d.intent);
    const done = await db
      .update(drafts)
      .set({ status: "abandoned" })
      .where(
        and(
          eq(drafts.id, d.id),
          inArray(drafts.status, ["draft", "pending"]),
          lt(drafts.lastActivityAt, new Date(now.getTime() - DRAFT_IDLE_MS)),
        ),
      )
      .returning({ id: drafts.id });
    n += done.length;
  }
  return n;
}
