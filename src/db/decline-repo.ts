// The pause after declined payments at checkout (§10.9 Pay, Proposal): 5 per draft and 10 per connection in an hour.
import { and, count, eq, gte, lt } from "drizzle-orm";
import type { connect } from "./client";
import { drafts, payDeclines } from "./schema";

type Db = ReturnType<typeof connect>["db"];

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const DECLINE_LIMIT = { perDraft: 5, perConnection: 10 };

/**
 * A `payment_intent.payment_failed` event for a checkout PaymentIntent: counted once per event, against the draft and
 * the connection that pressed Pay. Returns false when no draft has this PaymentIntent or the event was counted already.
 */
export async function recordDecline(
  db: Db,
  eventId: string,
  paymentIntentId: string,
  now = new Date(),
): Promise<boolean> {
  const [d] = await db
    .select({ id: drafts.id, connection: drafts.payConnection })
    .from(drafts)
    .where(eq(drafts.paymentIntentId, paymentIntentId));
  if (!d) return false;
  const rows = await db
    .insert(payDeclines)
    .values({ eventId, draftId: d.id, connection: d.connection, at: now })
    .onConflictDoNothing({ target: payDeclines.eventId })
    .returning({ eventId: payDeclines.eventId });
  return rows.length > 0;
}

/**
 * Whether Pay is paused for this draft (§10.9): 5 declines of this draft, or 10 from this connection (any draft), in
 * the last hour. `connection` is the visitor's (hashed) connection now; null counts the draft alone.
 */
export async function declinePaused(
  db: Db,
  draftId: string,
  connection: string | null,
  now = new Date(),
): Promise<boolean> {
  const since = new Date(now.getTime() - HOUR);
  const [byDraft] = await db
    .select({ n: count() })
    .from(payDeclines)
    .where(and(eq(payDeclines.draftId, draftId), gte(payDeclines.at, since)));
  if (byDraft.n >= DECLINE_LIMIT.perDraft) return true;
  if (!connection) return false;
  const [byConnection] = await db
    .select({ n: count() })
    .from(payDeclines)
    .where(
      and(eq(payDeclines.connection, connection), gte(payDeclines.at, since)),
    );
  return byConnection.n >= DECLINE_LIMIT.perConnection;
}

/** The daily clean-up (§12, 03:00 retention job): decline counts older than a day. */
export async function purgeDeclines(db: Db, now = new Date()): Promise<number> {
  const rows = await db
    .delete(payDeclines)
    .where(lt(payDeclines.at, new Date(now.getTime() - DAY)))
    .returning({ eventId: payDeclines.eventId });
  return rows.length;
}
