// Which review source this site uses now (§11.4): Linda's connected Business Profile (slice 9.6b), else the Places
// API with GOOGLE_PLACES_API_KEY and GOOGLE_PLACE_ID, else — never on the live site — the sample fixture.
import fixture from "@/db/fixtures/google-reviews.json";
import type { ApiReviewPage } from "@/lib/reviews";
import { isStaging } from "@/lib/staging";
import { placesSource, type ReviewSource } from "./reviews-source";

/** The sample reviews' “on Google” link (development and previews). */
export const SAMPLE_REVIEWS_URL = "https://www.google.com/maps";

/** The live site; the staging site (11.1) is built like it but keeps the sample reviews and the test sign-in. */
export const liveSite = () =>
  process.env.VERCEL_ENV === "production" && !isStaging();

export function fixtureSource(): ReviewSource {
  return {
    kind: "fixture",
    fetchAll: async () => ({
      ...(fixture as ApiReviewPage),
      reviewsUrl: SAMPLE_REVIEWS_URL,
    }),
  };
}

/** Without the Business Profile connection: Places when it is configured, else the fixture (not live), else none. */
export function fallbackSource(): ReviewSource | null {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  const placeId = process.env.GOOGLE_PLACE_ID;
  if (apiKey && placeId) return placesSource({ apiKey, placeId });
  return liveSite() ? null : fixtureSource();
}
