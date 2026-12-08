"use server";

import { logError } from "@/lib/log";
import { revalidatePath, updateTag } from "next/cache";
import {
  deleteGalleryPhoto,
  reorderGallery,
  reorderHome,
  saveGalleryPhoto,
  toggleHome,
} from "@/db/admin-gallery-repo";
import { connect } from "@/db/client";
import { GALLERY_TAG } from "@/db/home-repo";
import {
  checkEditPhoto,
  type EditPhotoErrors,
  type EditPhotoForm,
  type StarOutcome,
} from "@/lib/admin/gallery";
import { memberForSave } from "@/lib/admin/session";

/** The gallery page and Home's “Special idea?” follow at once (§9.18). */
function revalidateGallery() {
  updateTag(GALLERY_TAG);
  revalidatePath("/");
  revalidatePath("/gallery");
}

const ids = (x: unknown): x is number[] =>
  Array.isArray(x) && x.every((n) => Number.isInteger(n));

type Saved = { kind: "saved" | "changed" | "signed-out" | "failed" };

async function save(
  what: string,
  job: (db: ReturnType<typeof connect>["db"]) => Promise<boolean>,
): Promise<Saved> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  const { db, close } = connect();
  try {
    if (!(await job(db))) return { kind: "changed" };
    revalidateGallery();
    return { kind: "saved" };
  } catch (e) {
    logError(what, e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

/** Drag ⠿ in ALL PHOTOS (§9.18, Owner): saved at once. */
export async function reorderGalleryAction(order: number[]) {
  if (!ids(order)) return { kind: "failed" } as Saved;
  return save("reorder gallery", (db) => reorderGallery(db, order));
}

/** Drag in ON HOME (§9.18, Owner): saved at once. */
export async function reorderHomeAction(order: number[]) {
  if (!ids(order)) return { kind: "failed" } as Saved;
  return save("reorder home", (db) => reorderHome(db, order));
}

/** The star “On Home” (§9.18, Owner): saved at once. */
export async function toggleHomeAction(
  id: number,
): Promise<{ kind: StarOutcome | "gone" | "signed-out" | "failed" }> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  if (!Number.isInteger(id)) return { kind: "failed" };
  const { db, close } = connect();
  try {
    const kind = await toggleHome(db, id);
    if (kind === "added" || kind === "removed") revalidateGallery();
    return { kind };
  } catch (e) {
    logError("toggle home", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

/** After Add photos or Replace photo (the upload route stored them): the site follows (a new photo is hidden). */
export async function galleryChangedAction(): Promise<{
  kind: "saved" | "signed-out";
}> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  revalidateGallery();
  revalidatePath("/admin/gallery");
  return { kind: "saved" };
}

export type SavePhotoOutcome =
  | { kind: "saved" | "full" | "gone" | "signed-out" | "failed" }
  | { kind: "invalid"; errors: EditPhotoErrors };

/** Edit photo · Save (§9.18, Owner): live from the next page load. */
export async function saveGalleryPhotoAction(
  id: number,
  f: EditPhotoForm,
): Promise<SavePhotoOutcome> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  if (!Number.isInteger(id)) return { kind: "failed" };
  const r = checkEditPhoto({
    caption: String(f?.caption ?? ""),
    occasion: f?.occasion ? String(f.occasion) : null,
    alt: String(f?.alt ?? ""),
    showing: f?.showing === true,
    onHome: f?.onHome === true,
    focalX: Number(f?.focalX),
    focalY: Number(f?.focalY),
  });
  if (!r.ok) return { kind: "invalid", errors: r.errors };
  const { db, close } = connect();
  try {
    const kind = await saveGalleryPhoto(db, id, r.value);
    if (kind === "saved") {
      revalidateGallery();
      revalidatePath("/admin/gallery");
    }
    return { kind };
  } catch (e) {
    logError("save gallery photo", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

/** Delete this photo · Delete it (§9.18, Owner). */
export async function deleteGalleryPhotoAction(
  id: number,
): Promise<{ kind: "deleted" | "gone" | "signed-out" | "failed" }> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  const { db, close } = connect();
  try {
    if (!(await deleteGalleryPhoto(db, Number(id)))) return { kind: "gone" };
    revalidateGallery();
    revalidatePath("/admin/gallery");
    return { kind: "deleted" };
  } catch (e) {
    logError("delete gallery photo", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}
