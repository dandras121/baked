// The simulated Google (development and previews only, Bohoka 2026-12-01 „A”): answers like the real endpoints, so
// Connect Google, choosing a business, the sync and Disconnect can be tried and tested without Linda's account.
// Two ways to allow: an account with one business, or with two (to try “choose your business”).
import { NextResponse } from "next/server";
import fixture from "@/db/fixtures/google-reviews.json";
import { simulatedGoogle } from "./oauth";

export const SIM = {
  email: "linda@bakedbylinda.co.uk",
  account: "accounts/101",
  codes: { one: "sim-code-1", two: "sim-code-2" },
  refresh: { one: "sim-refresh-1", two: "sim-refresh-2" },
  access: { one: "sim-access-1", two: "sim-access-2" },
  businesses: [
    {
      name: "locations/201",
      title: "Baked by Linda",
      storefrontAddress: {
        addressLines: ["20 Church View"],
        locality: "Winchburgh",
        postalCode: "EH52 6SZ",
      },
      metadata: { mapsUri: "https://maps.google.com/?cid=201" },
    },
    {
      name: "locations/202",
      title: "Baked by Linda — workshops",
      storefrontAddress: {
        addressLines: ["1 Main Street"],
        locality: "Linlithgow",
        postalCode: "EH49 7AA",
      },
      metadata: { mapsUri: "https://maps.google.com/?cid=202" },
    },
  ],
};

export const notHere = () => new NextResponse("Not found", { status: 404 });
export const off = () => !simulatedGoogle();

/** Which simulated account an access token belongs to: one business, two, or none. */
export function who(req: Request): "one" | "two" | null {
  const t = req.headers.get("authorization")?.replace(/^Bearer /, "");
  return t === SIM.access.one ? "one" : t === SIM.access.two ? "two" : null;
}

export const reviewsPage = (token: string | null) => {
  const all = fixture.reviews;
  const start = token ? Number(token) : 0;
  const next = start + 50 < all.length ? String(start + 50) : undefined;
  return {
    reviews: all.slice(start, start + 50),
    averageRating: fixture.averageRating,
    totalReviewCount: fixture.totalReviewCount,
    ...(next ? { nextPageToken: next } : {}),
  };
};
