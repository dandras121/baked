import { describe, expect, it } from "vitest";
import page1 from "./fixtures/profile-page-1.json";
import page2 from "./fixtures/profile-page-2.json";
import places from "./fixtures/places.json";
import { placesSource, profileSource, SourceError } from "./reviews-source";

/** A fake fetch that answers from the recorded responses and remembers what was asked. */
function recorder(answers: unknown[], status = 200) {
  const asked: { url: string; headers: Record<string, string> }[] = [];
  const fake = (async (url: URL | string, init?: RequestInit) => {
    asked.push({
      url: String(url),
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    return new Response(JSON.stringify(answers[asked.length - 1] ?? {}), {
      status,
    });
  }) as typeof fetch;
  return { fake, asked };
}

describe("§11.4 the review sources (recorded responses)", () => {
  it("Business Profile: newest updated first, 50 a page, every page followed; the score from the API", async () => {
    const r = recorder([page1, page2]);
    const sync = await profileSource({
      accessToken: "token",
      location: "accounts/1/locations/2",
      fetch: r.fake,
    }).fetchAll();
    expect(r.asked.map((a) => a.url)).toEqual([
      "https://mybusiness.googleapis.com/v4/accounts/1/locations/2/reviews?orderBy=updateTime+desc&pageSize=50",
      "https://mybusiness.googleapis.com/v4/accounts/1/locations/2/reviews?orderBy=updateTime+desc&pageSize=50&pageToken=page-2",
    ]);
    expect(r.asked[0].headers.Authorization).toBe("Bearer token");
    expect(sync.reviews.map((x) => x.reviewId)).toEqual([
      "AbFvOqm1",
      "AbFvOqm2",
      "AbFvOqm3",
    ]);
    expect([sync.averageRating, sync.totalReviewCount]).toEqual([4.86, 3]);
  });

  it("Places: the 5 Google chooses in their original words, the score and the Maps link", async () => {
    const r = recorder([places]);
    const sync = await placesSource({
      apiKey: "key",
      placeId: "ChIJ123",
      fetch: r.fake,
    }).fetchAll();
    expect(r.asked[0].url).toBe(
      "https://places.googleapis.com/v1/places/ChIJ123",
    );
    expect(r.asked[0].headers["X-Goog-FieldMask"]).toBe(
      "rating,userRatingCount,reviews,googleMapsUri",
    );
    expect(sync.reviews).toEqual([
      {
        reviewId: "places/ChIJ123/reviews/ChZDSUhN1",
        reviewer: { displayName: "Eilidh Fraser" },
        starRating: "FIVE",
        comment: "Worth every penny and then some.",
        createTime: "2026-08-14T12:00:00Z",
        updateTime: "2026-08-14T12:00:00Z",
      },
      expect.objectContaining({ starRating: "THREE", comment: "Bona" }),
    ]);
    expect([
      sync.averageRating,
      sync.totalReviewCount,
      sync.reviewsUrl,
    ]).toEqual([4.9, 63, "https://maps.google.com/?cid=1234567890"]);
  });

  it("an error answer is a SourceError (the last values stay)", async () => {
    const r = recorder([{ error: { code: 403 } }], 403);
    await expect(
      profileSource({
        accessToken: "x",
        location: "accounts/1/locations/2",
        fetch: r.fake,
      }).fetchAll(),
    ).rejects.toBeInstanceOf(SourceError);
  });
});
