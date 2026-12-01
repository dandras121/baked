import type { Metadata } from "next";
import { connection } from "next/server";
import { ReviewsScreen } from "@/components/admin/reviews/reviews-screen";
import { connect, databaseUrl } from "@/db/client";
import { readSyncState } from "@/db/review-sync-repo";
import { adminReviews, readRating } from "@/db/reviews-repo";
import { requireMember } from "@/lib/admin/session";
import { readConnection } from "@/db/google-connection-repo";
import { simulatedGoogle } from "@/lib/google/oauth";
import { liveSite } from "@/lib/google/review-config";

export const metadata: Metadata = { title: "Google reviews" };
export const instant = false;

// Google reviews (§9.12, Decided 2026-10-22; 1797:12951, phone 1797:13035) — Owner only, read-only.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ google?: string }>;
}) {
  await connection();
  await requireMember("owner");
  if (!databaseUrl()) return null;
  const { db, close } = connect();
  try {
    const [reviews, rating, sync, connection] = await Promise.all([
      adminReviews(db),
      readRating(db),
      readSyncState(db),
      readConnection(db),
    ]);
    const { google } = await searchParams;
    const places = Boolean(
      process.env.GOOGLE_PLACES_API_KEY && process.env.GOOGLE_PLACE_ID,
    );
    return (
      <ReviewsScreen
        key={`${sync.checkedAt?.toISOString() ?? "never"}-${connection?.location ?? connection?.email ?? "none"}`}
        reviews={reviews}
        total={rating?.reviewCount ?? null}
        ratingTenths={rating?.ratingTenths ?? null}
        checkedAt={sync.checkedAt}
        problem={sync.problem}
        source={places ? "places" : liveSite() ? null : "fixture"}
        now={new Date()}
        connection={connection}
        connectable={Boolean(process.env.GOOGLE_CLIENT_ID) || simulatedGoogle()}
        google={google ?? null}
      />
    );
  } finally {
    await close();
  }
}
