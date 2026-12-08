import { and, eq, inArray, isNotNull, like, lt, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { connect, databaseUrl } from "../src/db/client";
import {
  complaints,
  contactMessages,
  drafts,
  enquiries,
  orders,
  teamMembers,
} from "../src/db/schema";

/**
 * Before a run: the orders earlier runs left behind (numbers BBL-E2E-…) are removed, so they never fill the daily
 * and weekly caps that later date tests depend on. Only test data has that prefix. So are the people each sign-in test
 * adds ({name}-{ms}-{n}@example.com, e2e/admin-helpers.ts), so the Team screen (§9.15) lists the seeded team, not
 * thousands; their sessions and codes go with them.
 * Also (10.1): the enquiries, complaints and contact messages the public-form tests send (each from a
 * {name}-{ms}@example.com address), the orders the checkout tests pay with the fake gateway (Mairi's test address,
 * a draft and a pi_fake… payment) and the drafts no test is using any more (idle for an hour, never paid), whose
 * holds and piles filled the calendar months the date tests pick.
 */
export default async function globalSetup() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // CI sets the variables directly.
  }
  if (!databaseUrl()) return;
  const { db, close } = connect();
  try {
    await db.delete(orders).where(like(orders.number, "BBL-E2E-%"));
    await db
      .delete(teamMembers)
      .where(
        sql`${teamMembers.email} ~ '^[^@]+-[0-9]{13}-[0-9]{1,3}@example[.]com$'`,
      );
    const testAddress = (column: AnyPgColumn) =>
      sql`${column} ~ '^[^@]+-[0-9]{13}@example[.]com$'`;
    await db.delete(enquiries).where(testAddress(enquiries.email));
    await db.delete(complaints).where(testAddress(complaints.email));
    await db.delete(contactMessages).where(testAddress(contactMessages.email));
    await db
      .delete(orders)
      .where(
        and(
          eq(orders.email, "mairi@example.co.uk"),
          isNotNull(orders.draftId),
          like(orders.paymentIntentId, "pi_fake%"),
        ),
      );
    await db
      .delete(drafts)
      .where(
        and(
          inArray(drafts.status, ["draft", "pending", "abandoned"]),
          lt(drafts.lastActivityAt, new Date(Date.now() - 60 * 60 * 1000)),
        ),
      );
  } finally {
    await close();
  }
}
