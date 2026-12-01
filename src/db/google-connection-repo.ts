// Linda's Google connection (§9.12 Connect Google; slice 9.6b) and the review source it gives. Until she connects,
// the fallback: the Places API when configured, else the sample fixture (never on the live site).
import { fallbackSource } from "@/lib/google/review-config";
import type { ReviewSource } from "@/lib/google/reviews-source";
/** The source the sync uses now. */
export async function reviewSource(): Promise<ReviewSource | null> {
  return fallbackSource();
}
