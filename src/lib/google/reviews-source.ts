// Where Linda's Google reviews come from (§11.4, Decided 2026-10-22). Small adapters, so the live keys are only
// configuration (CLAUDE.md §7): the Business Profile API with her connected account (every review, paged), else the
// Places API (New) Place Details (at most 5 reviews Google chooses, and the score), else — development and previews
// only — the sample fixture. Each returns one full sync in the Business Profile shape.
import type { ApiReview, ApiReviewPage, StarRating } from "@/lib/reviews";

export type ReviewSync = ApiReviewPage & {
  /** Linda's reviews on Google (new tab), when the source gives it. */
  reviewsUrl: string | null;
};
export type SourceKind = "profile" | "places" | "fixture";
export type ReviewSource = {
  kind: SourceKind;
  fetchAll(): Promise<ReviewSync>;
};
type Fetch = typeof fetch;

export class SourceError extends Error {}

async function json(res: Response, what: string) {
  if (!res.ok) throw new SourceError(`${what} answered ${res.status}`);
  return res.json();
}

/**
 * Business Profile API (`accounts.locations.reviews.list`): newest updated first, 50 a page, following
 * `nextPageToken` to the end. `location` is “accounts/{a}/locations/{l}”.
 */
export function profileSource(o: {
  accessToken: string;
  location: string;
  reviewsUrl?: string | null;
  fetch?: Fetch;
  /** The API's address (the simulated Google in development). */
  base?: string;
}): ReviewSource {
  const get = o.fetch ?? fetch;
  const base = o.base ?? "https://mybusiness.googleapis.com/v4";
  return {
    kind: "profile",
    async fetchAll() {
      const reviews: ApiReview[] = [];
      let first: ApiReviewPage | null = null;
      let token: string | undefined;
      for (let pages = 0; pages < 100; pages++) {
        const url = new URL(`${base}/${o.location}/reviews`);
        url.searchParams.set("orderBy", "updateTime desc");
        url.searchParams.set("pageSize", "50");
        if (token) url.searchParams.set("pageToken", token);
        const page = (await json(
          await get(url, {
            headers: { Authorization: `Bearer ${o.accessToken}` },
          }),
          "Google Business Profile",
        )) as Partial<ApiReviewPage>;
        first ??= {
          reviews: [],
          averageRating: page.averageRating ?? 0,
          totalReviewCount: page.totalReviewCount ?? 0,
        };
        reviews.push(...(page.reviews ?? []));
        token = page.nextPageToken;
        if (!token) break;
      }
      return {
        reviews,
        averageRating: first?.averageRating ?? 0,
        totalReviewCount: first?.totalReviewCount ?? reviews.length,
        reviewsUrl: o.reviewsUrl ?? null,
      };
    },
  };
}

type PlacesReview = {
  name: string;
  rating: number;
  text?: { text: string };
  originalText?: { text: string };
  authorAttribution?: { displayName?: string };
  publishTime: string;
};
const STAR_WORDS: StarRating[] = ["ONE", "TWO", "THREE", "FOUR", "FIVE"];

/** Places API (New) Place Details: `rating`, `userRatingCount`, and up to 5 reviews (their original words). */
export function placesSource(o: {
  apiKey: string;
  placeId: string;
  fetch?: Fetch;
}): ReviewSource {
  const get = o.fetch ?? fetch;
  return {
    kind: "places",
    async fetchAll() {
      const place = (await json(
        await get(
          `https://places.googleapis.com/v1/places/${encodeURIComponent(o.placeId)}`,
          {
            headers: {
              "X-Goog-Api-Key": o.apiKey,
              "X-Goog-FieldMask":
                "rating,userRatingCount,reviews,googleMapsUri",
            },
          },
        ),
        "Google Places",
      )) as {
        rating?: number;
        userRatingCount?: number;
        reviews?: PlacesReview[];
        googleMapsUri?: string;
      };
      return {
        reviews: (place.reviews ?? []).map((r) => ({
          reviewId: r.name,
          reviewer: {
            displayName: r.authorAttribution?.displayName ?? "A Google user",
          },
          starRating:
            STAR_WORDS[Math.min(5, Math.max(1, Math.round(r.rating))) - 1],
          comment: r.originalText?.text ?? r.text?.text,
          createTime: r.publishTime,
          updateTime: r.publishTime,
        })),
        averageRating: place.rating ?? 0,
        totalReviewCount: place.userRatingCount ?? 0,
        reviewsUrl: place.googleMapsUri ?? null,
      };
    },
  };
}
