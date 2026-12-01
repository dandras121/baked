import type { Metadata } from "next";
import { connection } from "next/server";
import { ReviewsScreen } from "@/components/admin/reviews/reviews-screen";
import { connect, databaseUrl } from "@/db/client";
import { readSyncState } from "@/db/review-sync-repo";
import { adminReviews, readRating } from "@/db/reviews-repo";
import { requireMember } from "@/lib/admin/session";
import { liveSite } from "@/lib/google/review-config";

export const metadata: Metadata = { title: "Google reviews" };
export const instant = false;

// Google reviews (§9.12, Decided 2026-10-22; 1797:12951, phone 1797:13035) — Owner only, read-only.
export default async function Page() {
  await connection();
  await requireMember("owner");
  if (!databaseUrl()) return null;
  const { db, close } = connect();
  try {
    const [reviews, rating, sync] = await Promise.all([
      adminReviews(db),
      readRating(db),
      readSyncState(db),
    ]);
    const places = Boolean(
      process.env.GOOGLE_PLACES_API_KEY && process.env.GOOGLE_PLACE_ID,
    );
    return (
      <ReviewsScreen
        key={sync.checkedAt?.toISOString() ?? "never"}
        reviews={reviews}
        total={rating?.reviewCount ?? null}
        ratingTenths={rating?.ratingTenths ?? null}
        checkedAt={sync.checkedAt}
        problem={sync.problem}
        source={places ? "places" : liveSite() ? null : "fixture"}
        now={new Date()}
      />
    );
  } finally {
    await close();
  }
}
