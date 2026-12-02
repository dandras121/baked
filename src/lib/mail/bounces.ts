// Bounces (§8.4 Failures, §9.16): what the mail provider's answer means, before the database is touched.
import { timingSafeEqual } from "node:crypto";

/** One answer from the provider about one sent e-mail (Postmark's MessageID = our `provider_id`). */
export type MailEvent =
  | { kind: "delivered"; messageId: string; at: Date }
  | {
      kind: "bounce";
      messageId: string;
      /** hard: the address is wrong or closed (Postmark deactivated it); soft: try again (§8.4). */
      severity: "hard" | "soft";
      at: Date;
      description: string;
    }
  | { kind: "spam"; messageId: string; at: Date };

/** Postmark bounce types that mean the address will not take mail: a hard bounce. */
const HARD = new Set(["HardBounce", "BadEmailAddress", "ManuallyDeactivated"]);
/** Answers that are not a failed delivery at all (an out-of-office is a delivered e-mail). */
const NOT_A_BOUNCE = new Set([
  "AutoResponder",
  "Subscribe",
  "Unsubscribe",
  "ChallengeVerification",
  "OpenRelayTest",
  "VirusNotification",
  "SpamNotification",
]);

const when = (v: unknown, fallback: Date) => {
  const d = typeof v === "string" ? new Date(v) : null;
  return d && Number.isFinite(d.getTime()) ? d : fallback;
};

/**
 * Reads a Postmark webhook body (Delivery, Bounce, SpamComplaint); null for anything else. A bounce Postmark has made
 * the address inactive for counts as hard, whatever its type (§8.4: “inactive recipient” = a hard bounce).
 */
export function readPostmarkEvent(
  body: unknown,
  now = new Date(),
): MailEvent | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const messageId = typeof b.MessageID === "string" ? b.MessageID : "";
  if (!messageId) return null;
  if (b.RecordType === "Delivery")
    return { kind: "delivered", messageId, at: when(b.DeliveredAt, now) };
  if (b.RecordType === "SpamComplaint" || b.Type === "SpamComplaint")
    return { kind: "spam", messageId, at: when(b.BouncedAt, now) };
  if (b.RecordType !== "Bounce") return null;
  const type = typeof b.Type === "string" ? b.Type : "";
  if (NOT_A_BOUNCE.has(type)) return null;
  return {
    kind: "bounce",
    messageId,
    severity: b.Inactive === true || HARD.has(type) ? "hard" : "soft",
    at: when(b.BouncedAt, now),
    description: String(b.Description ?? type).slice(0, 300),
  };
}

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * The webhook's own lock: Postmark calls `https://{user}:{password}@…/api/postmark/webhook`, which arrives as HTTP
 * basic auth. Without both set, nothing is accepted.
 */
export function webhookAllowed(
  header: string | null,
  user = process.env.POSTMARK_WEBHOOK_USER ?? "",
  password = process.env.POSTMARK_WEBHOOK_PASSWORD ?? "",
): boolean {
  if (!user || !password || !header?.startsWith("Basic ")) return false;
  const given = Buffer.from(header.slice(6), "base64").toString("utf8");
  return same(given, `${user}:${password}`);
}

/** The Fix and send address check (§9.16): one address, as on the order forms. */
export const FIX_WORDS = {
  invalid: "That does not look like a full email address — nothing was sent.",
  sent: (to: string) => `Fixed and sent to ${to}.`,
  gone: "This e-mail can no longer be sent — nothing was sent.",
  failed: "It was not sent — please try again.",
  note: "A bounce means the address is wrong or the mailbox is full. Fixing the address on the order and sending again is usually enough.",
};
