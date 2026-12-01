"use server";

import { revalidatePath, updateTag } from "next/cache";
import {
  reorderGallery,
  reorderHome,
  toggleHome,
} from "@/db/admin-gallery-repo";
import { connect } from "@/db/client";
import { GALLERY_TAG } from "@/db/home-repo";
import type { StarOutcome } from "@/lib/admin/gallery";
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
    console.error(what, e);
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
    console.error("toggle home", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}
