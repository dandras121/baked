// Availability (§9.11, §11.2), Owner: the calendar's counts, one day's orders, Close this day / Open this day.
import { and, asc, between, eq, gte, inArray, lte } from "drizzle-orm";
import {
  lastCalendarDay,
  type AdminCalendarInput,
} from "@/lib/admin/availability";
import {
  addDays,
  londonDate,
  weekStart,
  type CalendarDate,
} from "@/lib/london-time";
import type { connect } from "./client";
import { bookedAndHeld } from "./hold-repo";
import { closedDays, orderLines, orders, settings } from "./schema";
import { readSettings } from "./settings-repo";

type Db = ReturnType<typeof connect>["db"];

export type Availability = AdminCalendarInput & {
  bespokeLeadTimeWeeks: number;
  /** Linda's note on a closed day (“holiday”), when she wrote one. */
  notes: Record<CalendarDate, string>;
};

/** This month and the 12 ahead, with the weeks they touch (§9.11 Calendar). */
export async function readAvailability(
  db: Db,
  now = new Date(),
): Promise<Availability> {
  const today = londonDate(now);
  const last = lastCalendarDay(today);
  const from = weekStart(`${today.slice(0, 8)}01`);
  const to = addDays(last, 7);
  const [s, closed, counts] = await Promise.all([
    readSettings(db),
    db
      .select()
      .from(closedDays)
      .where(and(gte(closedDays.day, from), lte(closedDays.day, to))),
    bookedAndHeld(db, from, to, now),
  ]);
  return {
    today,
    leadTimeDays: s.leadTimeDays,
    bespokeLeadTimeWeeks: s.bespokeLeadTimeWeeks,
    dailyCap: s.dailyCap,
    weeklyCap: s.weeklyCap,
    closed: new Set(closed.map((c) => c.day)),
    notes: Object.fromEntries(
      closed.filter((c) => c.note).map((c) => [c.day, c.note!]),
    ),
    booked: counts.booked,
    held: counts.held,
  };
}

export type DayOrder = {
  id: number;
  number: string;
  name: string;
  handover: string;
  cakes: string[];
};

/** Tapping a day lists its orders (§9.11): the confirmed and completed ones, as the calendar counts them. */
export async function dayOrders(
  db: Db,
  day: CalendarDate,
): Promise<DayOrder[]> {
  const rows = await db
    .select({
      id: orders.id,
      number: orders.number,
      name: orders.customerName,
      handover: orders.handover,
      cake: orderLines.name,
    })
    .from(orders)
    .innerJoin(orderLines, eq(orderLines.orderId, orders.id))
    .where(
      and(
        eq(orders.date, day),
        inArray(orders.status, ["confirmed", "completed"]),
      ),
    )
    .orderBy(asc(orders.number), asc(orderLines.id));
  const list: DayOrder[] = [];
  for (const r of rows) {
    const o = list.find((x) => x.id === r.id);
    if (o) o.cakes.push(r.cake);
    else list.push({ ...r, cakes: [r.cake] });
  }
  return list;
}

/** Close this day: no new orders; its orders stay booked (§9.11, §10.4: lowering cancels nothing). */
export async function closeDay(db: Db, day: CalendarDate, note?: string) {
  await db
    .insert(closedDays)
    .values({ day, note: note?.trim() || null })
    .onConflictDoNothing();
}

/** Open this day: that day only, even inside a range (each day is stored on its own). */
export async function openDay(db: Db, day: CalendarDate) {
  await db.delete(closedDays).where(eq(closedDays.day, day));
}

/** Close a day · Close a range: each day stored on its own with the same note; a day already closed keeps its note. */
export async function closeDays(db: Db, days: CalendarDate[], note = "") {
  if (!days.length) return;
  await db
    .insert(closedDays)
    .values(days.map((day) => ({ day, note: note.trim() || null })))
    .onConflictDoNothing();
}

/** Open this range: every closed day from `from` to `to`. */
export async function openRange(db: Db, from: CalendarDate, to: CalendarDate) {
  await db.delete(closedDays).where(between(closedDays.day, from, to));
}

/** HOW MANY · HOW SOON · Change (§9.11): lowering a cap or the lead time cancels nothing (§10.4). */
export async function saveCapacity(
  db: Db,
  values: Partial<{
    dailyCap: number;
    weeklyCap: number;
    leadTimeDays: number;
    bespokeLeadTimeWeeks: number;
  }>,
) {
  await db
    .update(settings)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(settings.id, 1));
}
