// Linda's Google connection (§9.12 Connect Google) and the review source it gives (§11.4): with a chosen business,
// the Business Profile; until then the fallback — the Places API when configured, else the sample fixture (never on
// the live site).
import { eq } from "drizzle-orm";
import { SITE_URL } from "@/app/layout";
import {
  googleConfig,
  refreshAccess,
  seal,
  unseal,
  type Business,
} from "@/lib/google/oauth";
import { fallbackSource } from "@/lib/google/review-config";
import { profileSource, type ReviewSource } from "@/lib/google/reviews-source";
import type { connect } from "./client";
import { googleConnection } from "./schema";

type Db = ReturnType<typeof connect>["db"];

export type Connection = {
  email: string;
  location: string | null;
  title: string | null;
  mapsUri: string | null;
  choices: Business[];
};

export async function readConnection(db: Db): Promise<Connection | null> {
  const [r] = await db
    .select()
    .from(googleConnection)
    .where(eq(googleConnection.id, 1));
  return r
    ? {
        email: r.email,
        location: r.location,
        title: r.title,
        mapsUri: r.mapsUri,
        choices: (r.choices as Business[] | null) ?? [],
      }
    : null;
}

/** After the sign-in: kept with its token sealed; one business is chosen at once, several wait for Linda's choice. */
export async function saveConnection(
  db: Db,
  v: { email: string; refreshToken: string; businesses: Business[] },
) {
  const only = v.businesses.length === 1 ? v.businesses[0] : null;
  const row = {
    email: v.email,
    refreshToken: seal(v.refreshToken),
    location: only?.location ?? null,
    title: only?.title ?? null,
    mapsUri: only?.mapsUri ?? null,
    choices: only ? null : v.businesses,
    connectedAt: new Date(),
  };
  await db
    .insert(googleConnection)
    .values({ id: 1, ...row })
    .onConflictDoUpdate({ target: googleConnection.id, set: row });
}

/** Use this business: one of the choices only. */
export async function chooseBusiness(
  db: Db,
  location: string,
): Promise<boolean> {
  const c = await readConnection(db);
  const b = c?.choices.find((x) => x.location === location);
  if (!b) return false;
  await db
    .update(googleConnection)
    .set({
      location: b.location,
      title: b.title,
      mapsUri: b.mapsUri,
      choices: null,
    })
    .where(eq(googleConnection.id, 1));
  return true;
}

/** Disconnect: forgotten here; returns the refresh token so Google can be told too. */
export async function removeConnection(db: Db): Promise<string | null> {
  const [r] = await db
    .delete(googleConnection)
    .where(eq(googleConnection.id, 1))
    .returning({ token: googleConnection.refreshToken });
  return r ? unseal(r.token) : null;
}

/** The source the sync uses now (§11.4). */
export async function reviewSource(db: Db): Promise<ReviewSource | null> {
  const [r] = await db
    .select()
    .from(googleConnection)
    .where(eq(googleConnection.id, 1));
  const c = googleConfig(SITE_URL);
  if (!r?.location || !c) return fallbackSource();
  const refresh = unseal(r.refreshToken);
  return {
    kind: "profile",
    fetchAll: async () =>
      profileSource({
        accessToken: await refreshAccess(c, refresh),
        location: r.location!,
        reviewsUrl: r.mapsUri,
        base: c.endpoints.reviews,
      }).fetchAll(),
  };
}
