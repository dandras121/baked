"use server";

import { logError } from "@/lib/log";
import { updateTag } from "next/cache";
import { connect } from "@/db/client";
import { readSettings, writeSettings } from "@/db/settings-repo";
import { SETTINGS_TAG } from "@/db/site-settings";
import {
  checkSettings,
  type SettingsErrors,
  type SettingsForm,
} from "@/lib/admin/settings-form";
import { memberForSave } from "@/lib/admin/session";

export type SaveSettingsOutcome =
  | { kind: "saved" | "signed-out" | "failed" }
  | { kind: "invalid"; errors: SettingsErrors };

/**
 * Settings · Save (§9.14, Owner): applies from the next page load everywhere — the footer, the pages, the FAQ and
 * legal placeholders, checkout. The capacity stays (Availability's). Never a legal revision (§11.1).
 */
export async function saveSettingsAction(
  f: SettingsForm,
): Promise<SaveSettingsOutcome> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  const r = checkSettings({
    ...f,
    kitchenHandles: Array.isArray(f?.kitchenHandles) ? f.kitchenHandles : [],
  });
  if (!r.ok) return { kind: "invalid", errors: r.errors };
  const { db, close } = connect();
  try {
    const now = await readSettings(db);
    await writeSettings(db, { ...now, ...r.value });
    // Every page that shows a Setting reads it through the tagged cache, so the tag is enough. (Not revalidatePath
    // of the whole layout: that re-renders the /cakes/[slug] template without its address, which fails.)
    updateTag(SETTINGS_TAG);
    return { kind: "saved" };
  } catch (e) {
    logError("save settings", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}
