// The admin Availability calendar (§9.11, §11.2): what each day shows Linda. Pure: the server counts, this decides.
import { calendarMonths, monthDays, weekCount } from "@/lib/capacity";
import {
  addDays as addDaysTo,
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

/** HOW MANY · Change (§9.11): daily cap 1–20, weekly cap 1–100 and at least the daily cap. */
export function checkCaps(daily: string, weekly: string) {
  const d = Number(daily);
  const w = Number(weekly);
  const errors: { daily?: string; weekly?: string } = {};
  if (!/^\d+$/.test(daily.trim()) || d < 1 || d > 20)
    errors.daily = "1 to 20 cakes a day.";
  if (!/^\d+$/.test(weekly.trim()) || w < 1 || w > 100)
    errors.weekly = "1 to 100 cakes a week.";
  else if (!errors.daily && w < d)
    errors.weekly = "At least as many as in a day.";
  return Object.keys(errors).length
    ? ({ ok: false, errors } as const)
    : ({ ok: true, value: { dailyCap: d, weeklyCap: w } } as const);
}

/** HOW SOON · Change (§9.11): ready-made lead time 3–60 days, bespoke 1–26 weeks. */
export function checkLeadTimes(days: string, weeks: string) {
  const d = Number(days);
  const w = Number(weeks);
  const errors: { days?: string; weeks?: string } = {};
  if (!/^\d+$/.test(days.trim()) || d < 3 || d > 60)
    errors.days = "3 to 60 days.";
  if (!/^\d+$/.test(weeks.trim()) || w < 1 || w > 26)
    errors.weeks = "1 to 26 weeks.";
  return Object.keys(errors).length
    ? ({ ok: false, errors } as const)
    : ({
        ok: true,
        value: { leadTimeDays: d, bespokeLeadTimeWeeks: w },
      } as const);
}

export const NOTE_MAX = 60;

/**
 * Close a day · Close a range (§9.11): from today to the last day of the calendar (12 months ahead), the end not
 * before the start, a note of up to 60 characters. Returns the days, one by one.
 */
export function checkClose(
  from: string,
  to: string,
  note: string,
  today: CalendarDate,
  last: CalendarDate,
) {
  const isDate = (s: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
  const errors: { from?: string; to?: string; note?: string } = {};
  if (!isDate(from)) errors.from = "Choose a day.";
  else if (daysBetween(today, from) < 0)
    errors.from = "Choose today or a later day.";
  else if (daysBetween(from, last) < 0) errors.from = "Up to 12 months ahead.";
  if (!isDate(to)) errors.to = "Choose a day.";
  else if (!errors.from && daysBetween(from, to) < 0)
    errors.to = "Choose the first day or a later one.";
  else if (daysBetween(to, last) < 0) errors.to = "Up to 12 months ahead.";
  if (note.trim().length > NOTE_MAX)
    errors.note = `Up to ${NOTE_MAX} characters.`;
  if (Object.keys(errors).length) return { ok: false, errors } as const;
  const days: CalendarDate[] = [];
  for (let d = from; daysBetween(d, to) >= 0; d = addDaysTo(d, 1)) days.push(d);
  return { ok: true, value: { days, note: note.trim() } } as const;
}

/** The run of closed days a closed day belongs to (Open this range, §9.11); null when it is closed alone. */
export function closedRun(
  date: CalendarDate,
  closed: ReadonlySet<CalendarDate>,
): { from: CalendarDate; to: CalendarDate } | null {
  if (!closed.has(date)) return null;
  let from = date;
  let to = date;
  while (closed.has(addDaysTo(from, -1))) from = addDaysTo(from, -1);
  while (closed.has(addDaysTo(to, 1))) to = addDaysTo(to, 1);
  return from === to ? null : { from, to };
}

/** The calendar's last day: the end of the 12th month ahead (§9.11). */
export function lastCalendarDay(today: CalendarDate): CalendarDate {
  return monthDays(calendarMonths(today).at(-1)!).days.at(-1)!;
}
