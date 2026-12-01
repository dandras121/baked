// The admin Gallery (§9.18, Owner): the list in gallery order, drag ⠿, the four Home picks and their order, the star.
// Every change saves at once; the site's gallery and Home follow (the actions refresh their cache).
import { and, asc, eq, isNotNull } from "drizzle-orm";
import {
  starOutcome,
  type AdminGalleryPhoto,
  type StarOutcome,
} from "@/lib/admin/gallery";
import type { connect } from "./client";
import { galleryPhotos } from "./schema";

type Db = ReturnType<typeof connect>["db"];

export async function adminGalleryList(db: Db): Promise<AdminGalleryPhoto[]> {
  return db
    .select({
      id: galleryPhotos.id,
      caption: galleryPhotos.caption,
      altText: galleryPhotos.altText,
      imagePath: galleryPhotos.imagePath,
      occasion: galleryPhotos.occasion,
      showing: galleryPhotos.showing,
      position: galleryPhotos.position,
      homeOrder: galleryPhotos.homeOrder,
    })
    .from(galleryPhotos)
    .orderBy(asc(galleryPhotos.position), asc(galleryPhotos.id));
}

const same = (a: number[], b: number[]) =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join();

/** Drag ⠿ in ALL PHOTOS: `ids` is every photo in its new order; a list drawn before another change is refused. */
export async function reorderGallery(db: Db, ids: number[]): Promise<boolean> {
  const now = (await adminGalleryList(db)).map((p) => p.id);
  if (!same(now, ids)) return false;
  await db.transaction(async (tx) => {
    for (const [i, id] of ids.entries())
      await tx
        .update(galleryPhotos)
        .set({ position: i + 1 })
        .where(eq(galleryPhotos.id, id));
  });
  return true;
}

/** Drag in ON HOME: `ids` is the picks in their new order (1–4). */
export async function reorderHome(db: Db, ids: number[]): Promise<boolean> {
  const picks = await db
    .select({ id: galleryPhotos.id })
    .from(galleryPhotos)
    .where(isNotNull(galleryPhotos.homeOrder));
  if (
    !same(
      picks.map((p) => p.id),
      ids,
    )
  )
    return false;
  await db.transaction(async (tx) => {
    // The order is unique: clear it first, then number again.
    await tx
      .update(galleryPhotos)
      .set({ homeOrder: null })
      .where(isNotNull(galleryPhotos.homeOrder));
    for (const [i, id] of ids.entries())
      await tx
        .update(galleryPhotos)
        .set({ homeOrder: i + 1 })
        .where(eq(galleryPhotos.id, id));
  });
  return true;
}

/** The star (§9.18): off, or added at the end of ON HOME; four already there, or a hidden photo, change nothing. */
export async function toggleHome(
  db: Db,
  id: number,
): Promise<StarOutcome | "gone"> {
  return db.transaction(async (tx) => {
    const list = await adminGalleryList(tx as unknown as Db);
    const photo = list.find((p) => p.id === id);
    if (!photo) return "gone";
    const outcome = starOutcome(photo, list);
    if (outcome === "added")
      await tx
        .update(galleryPhotos)
        .set({
          homeOrder: list.filter((p) => p.homeOrder !== null).length + 1,
        })
        .where(eq(galleryPhotos.id, id));
    if (outcome === "removed") {
      const rest = list
        .filter((p) => p.homeOrder !== null && p.id !== id)
        .sort((a, b) => a.homeOrder! - b.homeOrder!);
      await tx
        .update(galleryPhotos)
        .set({ homeOrder: null })
        .where(and(isNotNull(galleryPhotos.homeOrder)));
      for (const [i, p] of rest.entries())
        await tx
          .update(galleryPhotos)
          .set({ homeOrder: i + 1 })
          .where(eq(galleryPhotos.id, p.id));
    }
    return outcome;
  });
}
