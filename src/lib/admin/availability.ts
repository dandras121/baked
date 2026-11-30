// The admin Availability calendar (§9.11, §11.2): what each day shows Linda. Pure: the server counts, this decides.
import { weekCount } from "@/lib/capacity";
import {
  daysBetween,
  formatLongDate,
  type CalendarDate,
} from "@/lib/london-time";

export type AdminDayKind =
  "past" | "too-soon" | "closed" | "full" | "booked" | "free";

export type AdminCalendarInput = {
  today: CalendarDate;
  leadTimeDays: number;
  dailyCap: number;
  weeklyCap: number;
  closed: ReadonlySet<CalendarDate>;
  /** Cakes of confirmed and completed orders on each day. */
  booked: ReadonlyMap<CalendarDate, number>;
  /** Cakes in customers' live holds on each day (a move being paid included). */
  held: ReadonlyMap<CalendarDate, number>;
};

export type AdminDay = {
  date: CalendarDate;
  kind: AdminDayKind;
  /** The words under the number: free · “1 of 2” · “2 of 2” · closed · too soon · full (the week is full). */
  label: string | null;
  /** “+1 held”, when customers hold the day right now. */
  heldLabel: string | null;
  booked: number;
  /** The day's accessible name: “Saturday 12 September: 1 of 2 booked”. */
  name: string;
};

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/**
 * One day (§9.11 Day labels): past (greyed, the count still shown) · too soon (inside the lead time) · closed by
 * Linda · full (the day's cap reached: “2 of 2”, or the week's: “full”) · booked (“1 of 2”) · free. Holds count
 * towards full as they do for customers (§10.4) and show as “+{n} held”.
 */
export function adminDay(date: CalendarDate, c: AdminCalendarInput): AdminDay {
  const booked = c.booked.get(date) ?? 0;
  const held = c.held.get(date) ?? 0;
  const counted = new Map(c.booked);
  for (const [d, n] of c.held) counted.set(d, (counted.get(d) ?? 0) + n);
  const ofCap = `${booked} of ${c.dailyCap}`;
  const ahead = daysBetween(c.today, date);
  const kind: AdminDayKind =
    ahead < 0
      ? "past"
      : ahead < c.leadTimeDays
        ? "too-soon"
        : c.closed.has(date)
          ? "closed"
          : booked + held >= c.dailyCap ||
              weekCount(date, counted) >= c.weeklyCap
            ? "full"
            : booked > 0
              ? "booked"
              : "free";
  const label =
    kind === "past"
      ? booked
        ? ofCap
        : null
      : kind === "too-soon"
        ? booked
          ? `${ofCap} · too soon`
          : "too soon"
        : kind === "closed"
          ? "closed"
          : kind === "free"
            ? "free"
            : kind === "booked" || booked + held >= c.dailyCap
              ? ofCap
              : booked
                ? `${ofCap} · full`
                : "full";
  const heldLabel = held > 0 && kind !== "past" ? `+${held} held` : null;
  const said =
    kind === "past"
      ? booked
        ? `past, ${ofCap} booked`
        : "past"
      : kind === "too-soon"
        ? booked
          ? `too soon, ${ofCap} booked`
          : "too soon"
        : kind === "closed"
          ? booked
            ? `closed by you, ${plural(booked, "cake", "cakes")} booked`
            : "closed by you"
          : kind === "free"
            ? "free"
            : kind === "booked"
              ? `${ofCap} booked`
              : booked + held >= c.dailyCap
                ? `${ofCap} booked — full`
                : `full — the week is full, ${ofCap} booked`;
  const name = `${formatLongDate(date, c.today)}: ${said}${
    heldLabel ? `, ${held} held by customers right now` : ""
  }`;
  return { date, kind, label, heldLabel, booked, name };
}

/** “{6} of {9} slots left this week” (§13): max(0, weekly cap − cakes counted this Monday–Sunday week). */
export function slotsLeftThisWeek(c: AdminCalendarInput): number {
  const counted = new Map(c.booked);
  for (const [d, n] of c.held) counted.set(d, (counted.get(d) ?? 0) + n);
  return Math.max(0, c.weeklyCap - weekCount(c.today, counted));
}

/** Close this day, on a day with orders (§9.11): “{Saturday 12 Sep} has {2} cakes booked — they stay booked; no new orders.” */
export function closeWithOrdersLine(day: string, booked: number) {
  return `${day} has ${plural(booked, "cake", "cakes")} booked — they stay booked; no new orders.`;
}
