// The admin Gallery (§9.18, Owner): the list in gallery order, drag ⠿, the four Home picks and their order, the star.
// Every change saves at once; the site's gallery and Home follow (the actions refresh their cache).
import { randomUUID } from "node:crypto";
import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { putPublic } from "@/lib/storage";
import { CakePhotoError, processCakePhoto } from "@/lib/uploads/cake-photo";
import {
  HOME_PICKS,
  starOutcome,
  type AdminGalleryPhoto,
  type StarOutcome,
} from "@/lib/admin/gallery";
import type { connect } from "./client";
import { enquiries, galleryPhotos } from "./schema";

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
      focalX: galleryPhotos.focalX,
      focalY: galleryPhotos.focalY,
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

type Photo =
  { ok: true; photo: AdminGalleryPhoto } | { ok: false; words: string };

async function sitesCopy(
  db: Db,
  data: Buffer,
): Promise<string | { words: string }> {
  try {
    const { data: jpeg } = await processCakePhoto(data);
    return putPublic(db, `gallery/${randomUUID()}.jpg`, jpeg, "image/jpeg");
  } catch (e) {
    if (e instanceof CakePhotoError) return { words: e.words };
    throw e;
  }
}

const one = async (db: Db, id: number) =>
  (await adminGalleryList(db)).find((p) => p.id === id) ?? null;

/** Add photos (§9.18): each new photo goes to the top, Hidden, not on Home, with an empty caption. */
export async function addGalleryPhoto(db: Db, data: Buffer): Promise<Photo> {
  const path = await sitesCopy(db, data);
  if (typeof path !== "string") return { ok: false, words: path.words };
  const id = await db.transaction(async (tx) => {
    await tx
      .update(galleryPhotos)
      .set({ position: sql`${galleryPhotos.position} + 1` });
    const [r] = await tx
      .insert(galleryPhotos)
      .values({ imagePath: path, position: 1, showing: false })
      .returning({ id: galleryPhotos.id });
    return r.id;
  });
  return { ok: true, photo: (await one(db, id))! };
}

/** Replace photo: the new picture, its focal point back in the centre; everything else stays. */
export async function replaceGalleryPhoto(
  db: Db,
  id: number,
  data: Buffer,
): Promise<Photo> {
  if (!(await one(db, id)))
    return {
      ok: false,
      words: "That photo was deleted meanwhile — nothing was changed.",
    };
  const path = await sitesCopy(db, data);
  if (typeof path !== "string")
    return {
      ok: false,
      words: path.words.replace("Nothing was added.", "Nothing was changed."),
    };
  await db
    .update(galleryPhotos)
    .set({ imagePath: path, focalX: 0.5, focalY: 0.5 })
    .where(eq(galleryPhotos.id, id));
  return { ok: true, photo: (await one(db, id))! };
}

/**
 * Edit photo · Save (§9.18): the caption, occasion, description, focal point, Showing / Hidden and Show on Home.
 * Hidden or Show on Home off takes it off Home (the others close the gap); on adds it at the end — unless four are
 * there already (“full”, nothing saved).
 */
export async function saveGalleryPhoto(
  db: Db,
  id: number,
  v: {
    caption: string;
    occasion: string | null;
    alt: string;
    showing: boolean;
    onHome: boolean;
    focalX: number;
    focalY: number;
  },
): Promise<"saved" | "full" | "gone"> {
  return db.transaction(async (tx) => {
    const list = await adminGalleryList(tx as unknown as Db);
    const photo = list.find((p) => p.id === id);
    if (!photo) return "gone";
    const picks = list
      .filter((p) => p.homeOrder !== null && p.id !== id)
      .sort((a, b) => a.homeOrder! - b.homeOrder!);
    const wantsHome = v.onHome && v.showing;
    if (wantsHome && photo.homeOrder === null && picks.length >= HOME_PICKS)
      return "full";
    await tx
      .update(galleryPhotos)
      .set({ homeOrder: null })
      .where(isNotNull(galleryPhotos.homeOrder));
    const order = wantsHome
      ? photo.homeOrder !== null
        ? [
            ...picks.slice(0, photo.homeOrder - 1),
            photo,
            ...picks.slice(photo.homeOrder - 1),
          ]
        : [...picks, photo]
      : picks;
    for (const [i, p] of order.entries())
      await tx
        .update(galleryPhotos)
        .set({ homeOrder: i + 1 })
        .where(eq(galleryPhotos.id, p.id));
    await tx
      .update(galleryPhotos)
      .set({
        caption: v.caption,
        occasion: v.occasion,
        altText: v.alt,
        showing: v.showing,
        focalX: v.focalX,
        focalY: v.focalY,
      })
      .where(eq(galleryPhotos.id, id));
    return "saved";
  });
}

/**
 * Delete this photo · Delete it (§9.18): gone from the gallery and Home; an enquiry “inspired by” it keeps its caption
 * (its thumbnail then shows the placeholder). The positions and Home picks after it close up.
 */
export async function deleteGalleryPhoto(db: Db, id: number): Promise<boolean> {
  return db.transaction(async (tx) => {
    const list = await adminGalleryList(tx as unknown as Db);
    const photo = list.find((p) => p.id === id);
    if (!photo) return false;
    await tx
      .update(enquiries)
      .set({ inspiredCaption: photo.caption })
      .where(eq(enquiries.inspiredPhotoId, id));
    await tx.delete(galleryPhotos).where(eq(galleryPhotos.id, id));
    const rest = list.filter((p) => p.id !== id);
    for (const [i, p] of rest.entries())
      if (p.position !== i + 1)
        await tx
          .update(galleryPhotos)
          .set({ position: i + 1 })
          .where(eq(galleryPhotos.id, p.id));
    if (photo.homeOrder !== null) {
      const picks = rest
        .filter((p) => p.homeOrder !== null)
        .sort((a, b) => a.homeOrder! - b.homeOrder!);
      await tx
        .update(galleryPhotos)
        .set({ homeOrder: null })
        .where(and(isNotNull(galleryPhotos.homeOrder)));
      for (const [i, p] of picks.entries())
        await tx
          .update(galleryPhotos)
          .set({ homeOrder: i + 1 })
          .where(eq(galleryPhotos.id, p.id));
    }
    return true;
  });
}
