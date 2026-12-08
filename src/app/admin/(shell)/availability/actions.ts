"use server";

import { logError } from "@/lib/log";
import { revalidatePath, updateTag } from "next/cache";
import {
  closeDay,
  closeDays,
  dayOrders,
  openDay,
  openRange,
  saveCapacity,
  type DayOrder,
} from "@/db/availability-repo";
import { connect } from "@/db/client";
import { SETTINGS_TAG } from "@/db/site-settings";
import {
  checkCaps,
  checkClose,
  checkLeadTimes,
  lastCalendarDay,
} from "@/lib/admin/availability";
import { memberForSave } from "@/lib/admin/session";
import { daysBetween, londonDate } from "@/lib/london-time";

const isDay = (d: unknown): d is string =>
  typeof d === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  !Number.isNaN(Date.parse(`${d}T00:00:00Z`));

/** Tapping a day (§9.11, Owner): its orders. null: signed out or not a day. */
export async function dayOrdersAction(day: string): Promise<DayOrder[] | null> {
  if (!(await memberForSave("owner")) || !isDay(day)) return null;
  const { db, close } = connect();
  try {
    return await dayOrders(db, day);
  } finally {
    await close();
  }
}

export type DayChange = { kind: "saved" | "past" | "signed-out" | "failed" };

/** Close this day / Open this day (§9.11, Owner): saved at once; a past day stays as it was. */
export async function setDayClosedAction(
  day: string,
  closed: boolean,
): Promise<DayChange> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  if (!isDay(day)) return { kind: "failed" };
  if (daysBetween(londonDate(new Date()), day) < 0) return { kind: "past" };
  const { db, close } = connect();
  try {
    await (closed ? closeDay(db, day) : openDay(db, day));
    revalidatePath("/admin/availability");
    return { kind: "saved" };
  } catch (e) {
    logError("availability day", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

async function run(
  what: string,
  job: (db: ReturnType<typeof connect>["db"]) => Promise<void>,
) {
  const { db, close } = connect();
  try {
    await job(db);
    revalidatePath("/admin/availability");
    return { kind: "saved" } as const;
  } catch (e) {
    logError(what, e);
    return { kind: "failed" } as const;
  } finally {
    await close();
  }
}

/** HOW MANY · Change · Save (§9.11, Owner): lowering a cap cancels nothing (§10.4). */
export async function saveCapsAction(daily: string, weekly: string) {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" } as const;
  const r = checkCaps(String(daily), String(weekly));
  if (!r.ok) return { kind: "invalid", errors: r.errors } as const;
  return run("availability caps", (db) => saveCapacity(db, r.value));
}

/** HOW SOON · Change · Save (§9.11, Owner): the site's lead-time words follow (§11.2), so the cached Settings go. */
export async function saveLeadTimesAction(days: string, weeks: string) {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" } as const;
  const r = checkLeadTimes(String(days), String(weeks));
  if (!r.ok) return { kind: "invalid", errors: r.errors } as const;
  const done = await run("availability lead times", (db) =>
    saveCapacity(db, r.value),
  );
  if (done.kind === "saved") updateTag(SETTINGS_TAG);
  return done;
}

/** Close a day · Close a range (§9.11, Owner): each day stored on its own with the note; orders stay booked. */
export async function closeRangeAction(from: string, to: string, note: string) {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" } as const;
  const today = londonDate(new Date());
  const r = checkClose(
    String(from),
    String(to),
    String(note ?? ""),
    today,
    lastCalendarDay(today),
  );
  if (!r.ok) return { kind: "invalid", errors: r.errors } as const;
  return run("availability close", (db) =>
    closeDays(db, r.value.days, r.value.note),
  );
}

/** Open this range (§9.11, Owner): its days from today on (past days stay as they were). */
export async function openRangeAction(from: string, to: string) {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" } as const;
  if (!isDay(from) || !isDay(to)) return { kind: "failed" } as const;
  const today = londonDate(new Date());
  const start = daysBetween(today, from) < 0 ? today : from;
  return run("availability open range", (db) => openRange(db, start, to));
}
