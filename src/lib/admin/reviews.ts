// The admin Google reviews screen (§9.12, Decided 2026-10-22): its words. Pure.
import { daysBetween, londonDate } from "@/lib/london-time";

/** Linda's Business Profile reviews, where Reply and Report happen (new tab). */
export const BUSINESS_PROFILE_REVIEWS = "https://business.google.com/reviews";

/** A review is “New” for a week. */
export const NEW_DAYS = 7;
export const isNew = (created: Date, now: Date) =>
  now.getTime() - created.getTime() < NEW_DAYS * 86_400_000;

const TIME = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Europe/London",
});
const DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/London",
});

/** “today, 03:00” · “yesterday, 03:00” · “28 Nov, 03:00” (London, 24-hour as the admin logs, §10.7). */
export function checkedWords(at: Date, now: Date): string {
  const d = daysBetween(londonDate(at), londonDate(now));
  const day = d === 0 ? "today" : d === 1 ? "yesterday" : DAY.format(at);
  return `${day}, ${TIME.format(at)}`;
}

/** “63 reviews on Google · 58 with text show on the home page · ★ 4.9 · last checked today, 03:00”. */
export function reviewsHeader(o: {
  total: number | null;
  withText: number;
  ratingTenths: number | null;
  checkedAt: Date | null;
  now: Date;
}): string {
  const parts: string[] = [];
  if (o.total !== null)
    parts.push(
      `${o.total.toLocaleString("en-GB")} ${o.total === 1 ? "review" : "reviews"} on Google`,
    );
  parts.push(`${o.withText} with text show on the home page`);
  if (o.ratingTenths !== null)
    parts.push(`★ ${(o.ratingTenths / 10).toFixed(1)}`);
  parts.push(
    o.checkedAt
      ? `last checked ${checkedWords(o.checkedAt, o.now)}`
      : "not checked yet",
  );
  return parts.join(" · ");
}
