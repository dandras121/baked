import { logError } from "@/lib/log";
// The Google review sync (§11.4, §12 daily 03:00, §9.12 Check now): one full sync from the source into the site's
// copy, its state remembered. A failed fetch keeps the last values and says what went wrong.
import { eq } from "drizzle-orm";
import { SourceError, type ReviewSource } from "@/lib/google/reviews-source";
import type { connect } from "./client";
import { importReviews } from "./reviews-repo";
import { reviewSync } from "./schema";

type Db = ReturnType<typeof connect>["db"];

/** Check now: at most once a minute (§9.12). */
export const CHECK_GAP_MS = 60_000;

export type SyncState = {
  source: string | null;
  attemptedAt: Date | null;
  checkedAt: Date | null;
  problem: string | null;
};

export async function readSyncState(db: Db): Promise<SyncState> {
  const [row] = await db.select().from(reviewSync).where(eq(reviewSync.id, 1));
  return (
    row ?? { source: null, attemptedAt: null, checkedAt: null, problem: null }
  );
}

export type SyncOutcome =
  | { kind: "done"; reviews: number }
  | { kind: "too-soon" | "off" }
  | { kind: "failed"; problem: string };

/** The words Linda sees when Google could not be reached (§10 errors in words). */
const PROBLEM =
  "Google did not answer — the reviews below are from the last check.";

export async function syncReviews(
  db: Db,
  source: ReviewSource | null,
  now = new Date(),
  opts: { gapMs?: number } = {},
): Promise<SyncOutcome> {
  if (!source) return { kind: "off" };
  const state = await readSyncState(db);
  if (
    opts.gapMs &&
    state.attemptedAt &&
    now.getTime() - state.attemptedAt.getTime() < opts.gapMs
  )
    return { kind: "too-soon" };
  const save = (v: Partial<typeof reviewSync.$inferInsert>) =>
    db
      .insert(reviewSync)
      .values({ id: 1, attemptedAt: now, ...v })
      .onConflictDoUpdate({
        target: reviewSync.id,
        set: { attemptedAt: now, ...v },
      });
  await save({});
  try {
    const sync = await source.fetchAll();
    await importReviews(db, sync, sync.reviewsUrl, now);
    await save({ source: source.kind, checkedAt: now, problem: null });
    return { kind: "done", reviews: sync.reviews.length };
  } catch (e) {
    if (!(e instanceof SourceError)) logError("review sync", e);
    await save({ problem: PROBLEM });
    return { kind: "failed", problem: PROBLEM };
  }
}
