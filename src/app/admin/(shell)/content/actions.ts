"use server";

import { revalidatePath, updateTag } from "next/cache";
import { deleteFaq, reorderFaq, saveFaq } from "@/db/admin-faq-repo";
import { connect } from "@/db/client";
import { FAQ_TAG } from "@/db/faq-repo";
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
    console.error("save faq", e);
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
    console.error("delete faq", e);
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
    console.error("reorder faq", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}
