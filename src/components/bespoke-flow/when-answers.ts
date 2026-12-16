/**
 * Step 2's answers (Bohoka 2026-12-16): how many people (a slider, 1–150) and the day (a calendar). Pure, so the rules
 * are tested on their own (when-answers.test.ts).
 */
import { dateRange } from "@/lib/bespoke";
import type { CalendarMonth } from "@/lib/capacity";
import {
  addDays,
  formatLongDate,
  weekdayIndex,
  type CalendarDate,
} from "@/lib/london-time";

/** The slider's top (Bohoka, answer 1A). It starts at 0, which is not an answer yet. */
export const PEOPLE_MAX = 150;

export type WhenAnswers = { people: number | null; date: CalendarDate | null };
export type Blank = keyof WhenAnswers;

/** The first blank still without an answer, in reading order (answer 4A: Done goes round till each has one). */
export function nextBlank(a: WhenAnswers): Blank | null {
  if (!a.people) return "people";
  if (!a.date) return "date";
  return null;
}

/** The day as the sentence writes it (answer 2A): 2026-12-31 → “31.12.26”. */
export function sentenceDate(date: CalendarDate): string {
  const [y, m, d] = date.split("-");
  return `${d}.${m}.${y.slice(2)}`;
}

/** The answer on the step indicator: “4 people · 31.12.26”. */
export function whenAnswer(a: { people: number; date: CalendarDate }): string {
  return `${a.people} ${a.people === 1 ? "person" : "people"} · ${sentenceDate(a.date)}`;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * The calendar's months, from this month to the last one a bespoke date may be in (§7.1: from tomorrow, at most two
 * years ahead). Days outside that are greyed out (“past”); there is no capacity here: Linda answers each enquiry.
 */
export function bespokeMonths(today: CalendarDate): {
  months: CalendarMonth[];
  longDates: Record<string, string>;
} {
  const { min, max } = dateRange(today);
  const months: CalendarMonth[] = [];
  const longDates: Record<string, string> = {};
  let day = `${today.slice(0, 7)}-01`;
  while (day.slice(0, 7) <= max.slice(0, 7)) {
    const key = day.slice(0, 7);
    const [y, m] = key.split("-").map(Number);
    const month: CalendarMonth = {
      key,
      label: `${MONTHS[m - 1]} ${y}`,
      lead: weekdayIndex(day),
      days: [],
      open: false,
    };
    for (; day.slice(0, 7) === key; day = addDays(day, 1)) {
      const can = day >= min && day <= max;
      month.days.push({
        date: day,
        n: Number(day.slice(8)),
        state: can ? "available" : "past",
      });
      if (can) month.open = true;
      longDates[day] = formatLongDate(day, today);
    }
    months.push(month);
  }
  return { months, longDates };
}
