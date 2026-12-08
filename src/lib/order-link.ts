// The status link (§6.1, §10.5): how long it works, what unlocks it, and the cookie that remembers the answer.
// The token is a random value stored with the order; the expiry is worked out here, never carried in the token.
import { createHmac, timingSafeEqual } from "node:crypto";
import { normalisePostcode } from "./handover";
import { addDays, londonInstant, type CalendarDate } from "./london-time";

/** Until 23:59 on the 30th day after the order's current date (a cancelled order keeps its date). */
export const statusLinkValidUntil = (date: CalendarDate) =>
  londonInstant(addDays(date, 30), 23, 59, 59);

export const statusLinkValid = (date: CalendarDate, now = new Date()) =>
  now.getTime() <= statusLinkValidUntil(date).getTime();

/** What the second check asks: the delivery postcode, or the last four digits of the phone (collection). */
export type CheckKind = "postcode" | "phone";
export const checkKind = (handover: string): CheckKind =>
  handover === "delivery" ? "postcode" : "phone";

const lastFour = (phone: string) => phone.replace(/\D/g, "").slice(-4);

/** Postcode: case and spaces ignored. Phone: exactly the last four digits. */
export function answerMatches(
  o: { handover: string; postcode: string | null; phone: string },
  answer: string,
): boolean {
  if (checkKind(o.handover) === "postcode") {
    const want = normalisePostcode(o.postcode ?? "").replace(/\s/g, "");
    return (
      want.length > 0 && normalisePostcode(answer).replace(/\s/g, "") === want
    );
  }
  const digits = answer.replace(/\s/g, "");
  return /^\d{4}$/.test(digits) && digits === lastFour(o.phone);
}

export const CHECK = {
  /** Wrong answers on one link before it locks, and for how long (§6.1). */
  perLink: 5,
  lockMs: 15 * 60 * 1000,
  /** Wrong answers per connection per hour, across all links. */
  perConnection: 20,
  /** The unlock cookie lasts 24 hours. */
  cookieMs: 24 * 60 * 60 * 1000,
} as const;

export const UNLOCK_COOKIE = "bbl_unlock";

function secret() {
  return process.env.RATE_LIMIT_SALT || "bbl-development";
}
const mac = (token: string, until: number) =>
  createHmac("sha256", secret())
    .update(`unlock:${token}:${until}`)
    .digest("base64url")
    .slice(0, 27);

/** The cookie value for a link: its own expiry and a signature over the token (scoped to the link's path). */
export function unlockValue(token: string, now = Date.now()): string {
  const until = now + CHECK.cookieMs;
  return `${until.toString(36)}.${mac(token, until)}`;
}

export function unlockValid(
  token: string,
  value: string | undefined,
  now = Date.now(),
): boolean {
  const [time, sig] = (value ?? "").split(".");
  const until = parseInt(time ?? "", 36);
  if (!sig || !Number.isFinite(until) || until < now) return false;
  const want = Buffer.from(mac(token, until));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

export { LINK_COPY } from "./order-link-copy";
