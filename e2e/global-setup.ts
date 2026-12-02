import { like, sql } from "drizzle-orm";
import { connect, databaseUrl } from "../src/db/client";
import { orders, teamMembers } from "../src/db/schema";

/**
 * Before a run: the orders earlier runs left behind (numbers BBL-E2E-…) are removed, so they never fill the daily
 * and weekly caps that later date tests depend on. Only test data has that prefix. So are the people each sign-in test
 * adds ({name}-{ms}-{n}@example.com, e2e/admin-helpers.ts), so the Team screen (§9.15) lists the seeded team, not
 * thousands; their sessions and codes go with them.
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
  } finally {
    await close();
  }
}
