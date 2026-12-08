"use server";

import { logError } from "@/lib/log";
import { revalidatePath, updateTag } from "next/cache";
import { connect } from "@/db/client";
import { SITE_URL } from "@/app/layout";
import {
  chooseBusiness,
  readConnection,
  removeConnection,
  reviewSource,
} from "@/db/google-connection-repo";
import { googleConfig, revoke } from "@/lib/google/oauth";
import { CHECK_GAP_MS, syncReviews } from "@/db/review-sync-repo";
import { REVIEWS_TAG } from "@/db/reviews-repo";
import { memberForSave } from "@/lib/admin/session";

/** Check now (§9.12, Owner): sync at once, at most once a minute; Home follows. */
export async function checkNowAction(): Promise<{
  kind: "done" | "too-soon" | "off" | "failed" | "signed-out";
  reviews?: number;
}> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  const { db, close } = connect();
  try {
    const r = await syncReviews(db, await reviewSource(db), new Date(), {
      gapMs: CHECK_GAP_MS,
    });
    if (r.kind === "done") {
      updateTag(REVIEWS_TAG);
      revalidatePath("/");
      revalidatePath("/admin/testimonials");
      return { kind: "done", reviews: r.reviews };
    }
    return { kind: r.kind };
  } catch (e) {
    logError("check now", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

/** The first sync after connecting (no once-a-minute limit): the reviews switch to the Business Profile at once. */
async function firstSync(db: ReturnType<typeof connect>["db"]) {
  const r = await syncReviews(db, await reviewSource(db), new Date());
  if (r.kind === "done") {
    updateTag(REVIEWS_TAG);
    revalidatePath("/");
  }
  revalidatePath("/admin/testimonials");
  return r.kind;
}

/** After the sign-in with one business (?google=connected): fetch its reviews now. */
export async function firstSyncAction(): Promise<{ kind: string }> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  const { db, close } = connect();
  try {
    if (!(await readConnection(db))?.location) return { kind: "off" };
    return { kind: await firstSync(db) };
  } finally {
    await close();
  }
}

/** Use this business (§9.12 Connect Google: “picks the business”), then its reviews at once. */
export async function chooseBusinessAction(
  location: string,
): Promise<{ kind: "done" | "failed" | "gone" | "signed-out" }> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  const { db, close } = connect();
  try {
    if (!(await chooseBusiness(db, String(location)))) return { kind: "gone" };
    const k = await firstSync(db);
    return { kind: k === "done" ? "done" : "failed" };
  } catch (e) {
    logError("choose business", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

/** Disconnect (§9.12): Google is told, the connection forgotten; the reviews fall back (Places, or none). */
export async function disconnectAction(): Promise<{
  kind: "done" | "signed-out";
}> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  const { db, close } = connect();
  try {
    const token = await removeConnection(db);
    const c = googleConfig(SITE_URL);
    if (token && c) await revoke(c, token);
    await firstSync(db);
    return { kind: "done" };
  } finally {
    await close();
  }
}
