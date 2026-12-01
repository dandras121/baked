import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import page1 from "@/lib/google/fixtures/profile-page-1.json";
import page2 from "@/lib/google/fixtures/profile-page-2.json";
import {
  profileSource,
  SourceError,
  type ReviewSource,
} from "@/lib/google/reviews-source";
import { connect } from "./client";
import { CHECK_GAP_MS, readSyncState, syncReviews } from "./review-sync-repo";
import { adminReviews, readRating } from "./reviews-repo";
import { googleRating, googleReviews, reviewSync } from "./schema";

const url = process.env.TEST_DATABASE_URL;

/** The recorded Business Profile answers, page by page. */
const recorded = () => {
  let n = 0;
  return profileSource({
    accessToken: "t",
    location: "accounts/1/locations/2",
    reviewsUrl: "https://g.page/r/x/review",
    fetch: (async () =>
      new Response(JSON.stringify([page1, page2][n++]))) as typeof fetch,
  });
};
const broken: ReviewSource = {
  kind: "profile",
  fetchAll: async () => {
    throw new SourceError("Google Business Profile answered 500");
  },
};

describe.skipIf(!url)("database: the Google review sync (§11.4, §9.12)", () => {
  const conn = url ? connect(url) : null;
  const db = () => conn!.db;
  const t0 = new Date("2026-12-01T03:00:00Z");

  beforeAll(async () => {
    await migrate(db(), { migrationsFolder: "drizzle" });
    await db().delete(googleReviews);
    await db().delete(googleRating);
    await db().delete(reviewSync);
  });
  afterAll(async () => {
    await db().delete(googleReviews);
    await db().delete(googleRating);
    await db().delete(reviewSync);
    await conn?.close();
  });

  it("a full sync: every page stored, the score, the state; the text in its own words", async () => {
    expect(await syncReviews(db(), recorded(), t0)).toEqual({
      kind: "done",
      reviews: 3,
    });
    const list = await adminReviews(db());
    expect(list.map((r) => [r.name, r.text])).toEqual([
      [
        "Iona Fraser",
        "It arrived looking better than the drawing, and the sponge was still soft two days later.",
      ],
      ["Callum Reid", "Molt bo"],
    ]);
    expect(await readRating(db())).toMatchObject({
      ratingTenths: 49,
      reviewCount: 3,
      reviewsUrl: "https://g.page/r/x/review",
    });
    expect(await readSyncState(db())).toMatchObject({
      source: "profile",
      checkedAt: t0,
      problem: null,
    });
  });

  it("Check now once a minute; a failure keeps the last values and says so; no source is off", async () => {
    const t1 = new Date(t0.getTime() + 30_000);
    expect(
      await syncReviews(db(), broken, t1, { gapMs: CHECK_GAP_MS }),
    ).toEqual({ kind: "too-soon" });
    const t2 = new Date(t0.getTime() + 61_000);
    expect(
      await syncReviews(db(), broken, t2, { gapMs: CHECK_GAP_MS }),
    ).toEqual({
      kind: "failed",
      problem:
        "Google did not answer — the reviews below are from the last check.",
    });
    expect((await adminReviews(db())).length).toBe(2);
    expect(await readSyncState(db())).toMatchObject({
      checkedAt: t0,
      attemptedAt: t2,
      problem: expect.any(String),
    });
    expect(await syncReviews(db(), null, t2)).toEqual({ kind: "off" });
    // The next good check clears the problem.
    expect(
      (await syncReviews(db(), recorded(), new Date(t2.getTime() + 61_000)))
        .kind,
    ).toBe("done");
    expect((await readSyncState(db())).problem).toBeNull();
  });
});
