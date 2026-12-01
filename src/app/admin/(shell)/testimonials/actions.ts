"use server";

import { revalidatePath, updateTag } from "next/cache";
import { connect } from "@/db/client";
import { reviewSource } from "@/db/google-connection-repo";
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
    const r = await syncReviews(db, await reviewSource(), new Date(), {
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
    console.error("check now", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}
