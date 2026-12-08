"use server";

import { logError } from "@/lib/log";
import { revalidatePath, updateTag } from "next/cache";
import { deleteFaq, reorderFaq, saveFaq } from "@/db/admin-faq-repo";
import { connect } from "@/db/client";
import { FAQ_TAG } from "@/db/faq-repo";
import {
  LEGAL_TAG,
  readLegalRevision,
  saveLegalRevision,
} from "@/db/legal-repo";
import {
  checkLegal,
  type LegalErrors,
  type LegalForm,
} from "@/lib/admin/legal-form";
import { LEGAL_SEED } from "@/lib/legal-seed";
import { isPageSlot, PAGE_PHOTO_SLOTS } from "@/lib/page-photos";
import { PAGE_PHOTOS_TAG, updatePagePhoto } from "@/db/page-photo-repo";
import { checkFaq, type FaqErrors, type FaqForm } from "@/lib/admin/faq-form";
import { memberForSave } from "@/lib/admin/session";
import { FAQ_CATEGORIES, type FaqCategory } from "@/lib/faq";

/** The FAQ page and its #anchors follow at once (§9.12). */
function revalidateFaq() {
  updateTag(FAQ_TAG);
  revalidatePath("/faq");
  revalidatePath("/admin/content");
}

export type SaveFaqOutcome =
  | { kind: "saved"; id: number }
  | { kind: "invalid"; errors: FaqErrors }
  | { kind: "gone" | "signed-out" | "failed" };

/** Add a question · Edit · Save (§9.12, Owner). */
export async function saveFaqAction(
  id: number | null,
  f: FaqForm,
): Promise<SaveFaqOutcome> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  const r = checkFaq({
    question: String(f?.question ?? ""),
    category: String(f?.category ?? ""),
    answer: String(f?.answer ?? ""),
  });
  if (!r.ok) return { kind: "invalid", errors: r.errors };
  const { db, close } = connect();
  try {
    const saved = await saveFaq(db, Number.isInteger(id) ? id : null, r.value);
    if (saved === null) return { kind: "gone" };
    revalidateFaq();
    return { kind: "saved", id: saved };
  } catch (e) {
    logError("save faq", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

/** Delete this question · Delete it (§9.12, Owner). */
export async function deleteFaqAction(
  id: number,
): Promise<{ kind: "deleted" | "gone" | "signed-out" | "failed" }> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  const { db, close } = connect();
  try {
    if (!(await deleteFaq(db, Number(id)))) return { kind: "gone" };
    revalidateFaq();
    return { kind: "deleted" };
  } catch (e) {
    logError("delete faq", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

/** Drag ⠿ within a category (§9.12, Owner): saved at once. */
export async function reorderFaqAction(
  category: string,
  ids: number[],
): Promise<{ kind: "saved" | "changed" | "signed-out" | "failed" }> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  if (
    !FAQ_CATEGORIES.some((c) => c.key === category) ||
    !Array.isArray(ids) ||
    ids.some((x) => !Number.isInteger(x))
  )
    return { kind: "failed" };
  const { db, close } = connect();
  try {
    if (!(await reorderFaq(db, category as FaqCategory, ids)))
      return { kind: "changed" };
    updateTag(FAQ_TAG);
    revalidatePath("/faq");
    return { kind: "saved" };
  } catch (e) {
    logError("reorder faq", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

export type SaveLegalOutcome =
  | { kind: "saved" | "unchanged" }
  | { kind: "invalid"; errors: LegalErrors }
  | { kind: "signed-out" | "failed" };

/**
 * A legal page · Save (§9.12, Owner): a new revision dated today (London); earlier ones are never changed. Saving the
 * same words again makes no revision.
 */
export async function saveLegalAction(
  slug: string,
  f: LegalForm,
): Promise<SaveLegalOutcome> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  const page = LEGAL_SEED.find((p) => p.slug === slug);
  if (!page) return { kind: "failed" };
  const r = checkLegal({
    intro: String(f?.intro ?? ""),
    body: String(f?.body ?? ""),
  });
  if (!r.ok) return { kind: "invalid", errors: r.errors };
  const { db, close } = connect();
  try {
    const now = await readLegalRevision(db, page.slug);
    if (now && now.intro === r.value.intro && now.body === r.value.body)
      return { kind: "unchanged" };
    await saveLegalRevision(db, {
      slug: page.slug,
      title: now?.title ?? page.title,
      ...r.value,
    });
    updateTag(LEGAL_TAG);
    revalidatePath(`/${page.slug}`);
    revalidatePath("/admin/content");
    return { kind: "saved" };
  } catch (e) {
    logError("save legal", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

/** The pages that show a page photo follow at once (§9.12). */
function revalidatePagePhotos() {
  updateTag(PAGE_PHOTOS_TAG);
  for (const p of new Set(PAGE_PHOTO_SLOTS.map((s) => s.page)))
    revalidatePath(p);
  revalidatePath("/admin/content");
}

/** After Replace (the upload route stored it): the site shows it from now. */
export async function pagePhotoChangedAction(): Promise<{
  kind: "saved" | "signed-out";
}> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  revalidatePagePhotos();
  return { kind: "saved" };
}

/** A page photo's focal point or alt text (§9.12, Owner), saved at once. */
export async function updatePagePhotoAction(
  slot: string,
  patch: { alt?: string; focalX?: number; focalY?: number },
): Promise<{ kind: "saved" | "gone" | "signed-out" | "failed" }> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  if (!isPageSlot(slot)) return { kind: "failed" };
  const { db, close } = connect();
  try {
    if (
      !(await updatePagePhoto(db, slot, {
        alt: typeof patch?.alt === "string" ? patch.alt : undefined,
        focalX: Number(patch?.focalX),
        focalY: Number(patch?.focalY),
      }))
    )
      return { kind: "gone" };
    revalidatePagePhotos();
    return { kind: "saved" };
  } catch (e) {
    logError("page photo", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}
