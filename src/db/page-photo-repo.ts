// Page photos (§9.12): Replace (a new upload, the focal point back to the centre), the focal point and the alt text,
// each saved at once. The site reads them through a cache that every change refreshes.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { cacheTag } from "next/cache";
import { PAGE_ALT_MAX, type PagePhoto, type PageSlot } from "@/lib/page-photos";
import { putPublic } from "@/lib/storage";
import { CakePhotoError, processCakePhoto } from "@/lib/uploads/cake-photo";
import { connect, databaseUrl } from "./client";
import { pagePhotos } from "./schema";

type Db = ReturnType<typeof connect>["db"];

export const PAGE_PHOTOS_TAG = "page-photos";

export async function readPagePhotos(
  db: Db,
): Promise<Partial<Record<PageSlot, PagePhoto>>> {
  const rows = await db.select().from(pagePhotos);
  return Object.fromEntries(
    rows.map((r) => [
      r.slot,
      { src: r.path, alt: r.altText, focalX: r.focalX, focalY: r.focalY },
    ]),
  );
}

/** For the site's pages: cached until a page photo changes. Empty without a database. */
export async function getPagePhotos(): Promise<
  Partial<Record<PageSlot, PagePhoto>>
> {
  "use cache";
  cacheTag(PAGE_PHOTOS_TAG);
  if (!databaseUrl()) return {};
  const { db, close } = connect();
  try {
    return await readPagePhotos(db);
  } finally {
    await close();
  }
}

/** Replace: the site's copy (upright, no metadata, at most 2400 px); the alt text stays, the focal point is centred. */
export async function setPagePhoto(
  db: Db,
  slot: PageSlot,
  data: Buffer,
): Promise<{ ok: true; photo: PagePhoto } | { ok: false; words: string }> {
  let jpeg: Buffer;
  try {
    jpeg = (await processCakePhoto(data)).data;
  } catch (e) {
    if (e instanceof CakePhotoError)
      return {
        ok: false,
        words: e.words.replace("Nothing was added.", "Nothing was changed."),
      };
    throw e;
  }
  const path = await putPublic(
    db,
    `pages/${slot}/${randomUUID()}.jpg`,
    jpeg,
    "image/jpeg",
  );
  const [row] = await db
    .insert(pagePhotos)
    .values({ slot, path })
    .onConflictDoUpdate({
      target: pagePhotos.slot,
      set: { path, focalX: 0.5, focalY: 0.5, updatedAt: new Date() },
    })
    .returning();
  return {
    ok: true,
    photo: {
      src: row.path,
      alt: row.altText,
      focalX: row.focalX,
      focalY: row.focalY,
    },
  };
}

/** The focal point (kept between 0 and 1) or the alt text (up to 160) of a slot that has a photo. */
export async function updatePagePhoto(
  db: Db,
  slot: PageSlot,
  patch: { alt?: string; focalX?: number; focalY?: number },
): Promise<boolean> {
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const set: Partial<typeof pagePhotos.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (patch.alt !== undefined)
    set.altText = patch.alt.trim().slice(0, PAGE_ALT_MAX);
  if (Number.isFinite(patch.focalX)) set.focalX = clamp(patch.focalX!);
  if (Number.isFinite(patch.focalY)) set.focalY = clamp(patch.focalY!);
  const r = await db
    .update(pagePhotos)
    .set(set)
    .where(eq(pagePhotos.slot, slot))
    .returning({ slot: pagePhotos.slot });
  return r.length > 0;
}
