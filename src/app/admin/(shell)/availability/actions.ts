"use server";

import { revalidatePath } from "next/cache";
import {
  closeDay,
  dayOrders,
  openDay,
  type DayOrder,
} from "@/db/availability-repo";
import { connect } from "@/db/client";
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
    console.error("availability day", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}
