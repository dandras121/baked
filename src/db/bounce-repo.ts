import { logError } from "@/lib/log";
// Bounces (§8.4 Failures, §9.16): the mail provider's answers on the send log, the “E-mail bounced” flag on the order
// or enquiry, Linda's alert, a spam complaint on e-mail 5 as an unsubscribe, and Fix and send.
import { and, eq, inArray } from "drizzle-orm";
import { HIDDEN_KEYS, TEMPLATE_NUMBER, emailName } from "@/lib/admin/email-log";
import { memberChange } from "@/lib/admin/versions";
import { isEmail } from "@/lib/contact";
import type { MailEvent } from "@/lib/mail/bounces";
import { afterFailure } from "@/lib/mail/queue";
import type { Transport } from "@/lib/mail/transport";
import type { connect } from "./client";
import { emailHash, recordConsent } from "./consent-repo";
import { aboutOf, logSend, resend } from "./email-log-repo";
import { queueMail } from "./mail-repo";
import { enquiries, mailSends, orders, paymentLinks } from "./schema";
import { readSettings } from "./settings-repo";
import { saveOrderVersioned } from "./versioned";

type Db = ReturnType<typeof connect>["db"];
type Send = typeof mailSends.$inferSelect;

const hidden = (key: string) =>
  HIDDEN_KEYS.some((k) => key.startsWith(k.replace(/%$/, "")));

/** The order an e-mail is about: from its key, or its payment link's order. */
async function orderOf(db: Db, key: string) {
  const a = aboutOf(key);
  let id = a.order;
  if (!id && a.pay) {
    const [l] = await db
      .select({ orderId: paymentLinks.orderId })
      .from(paymentLinks)
      .where(eq(paymentLinks.id, a.pay));
    id = l?.orderId;
  }
  if (!id) return null;
  const [o] = await db.select().from(orders).where(eq(orders.id, id));
  return o ?? null;
}

/**
 * A hard bounce, a spam complaint, or an address Postmark refused as inactive (§8.4): the send reads Bounced; a
 * customer e-mail flags its order or enquiry “E-mail bounced” and Linda gets the alert — except a spam complaint on
 * e-mail 5, which only unsubscribes the address (§6.10). Once per send: a repeated answer changes nothing.
 */
export async function markBounced(
  db: Db,
  row: Send,
  kind: "hard" | "spam" | "inactive",
  at: Date,
  now = new Date(),
) {
  const done = await db
    .update(mailSends)
    .set({ status: "bounced", bounce: kind, bouncedAt: at })
    .where(
      and(
        eq(mailSends.id, row.id),
        inArray(mailSends.status, ["queued", "sent", "delivered"]),
      ),
    )
    .returning({ id: mailSends.id });
  if (!done.length) return;
  const number = TEMPLATE_NUMBER[row.template] ?? null;
  // E-mails to Linda (4, the alerts) and the hidden sends raise nothing: the alert would go to the same mailbox.
  if (!number || number === "4" || hidden(row.key)) return;
  if (number === "5" && kind === "spam") {
    await recordConsent(
      db,
      emailHash(row.to),
      "yearly",
      "out",
      "complaint",
      null,
      at,
    );
    return;
  }
  const o = await orderOf(db, row.key);
  const ref = aboutOf(row.key).enquiry;
  let name = row.to;
  if (o) {
    await db
      .update(orders)
      .set({ emailBouncedAt: at })
      .where(eq(orders.id, o.id));
    name = o.customerName;
  } else if (ref) {
    const [e] = await db
      .update(enquiries)
      .set({ emailBouncedAt: at })
      .where(eq(enquiries.reference, ref))
      .returning({ name: enquiries.name });
    if (e) name = e.name;
  }
  await queueMail(
    db,
    {
      key: `alert:email-bounced:${row.id}`,
      template: "alert",
      data: {
        kind: "email-bounced",
        view: {
          name,
          number: o?.number ?? null,
          subject:
            row.subject ??
            emailName(
              row.template,
              (row.data ?? {}) as Record<string, unknown>,
              row.key,
            ),
        },
      },
      to: (await readSettings(db)).email,
    },
    now,
  );
}

/**
 * One answer from the mail provider (the webhook, §8.4): Delivered; a soft bounce is retried like any failure until
 * the e-mail's deadline; a hard bounce or a spam complaint is marked Bounced. “unknown” when no send has that id.
 */
export async function applyMailEvent(
  db: Db,
  ev: MailEvent,
  now = new Date(),
): Promise<"applied" | "unknown"> {
  const [row] = await db
    .select()
    .from(mailSends)
    .where(eq(mailSends.providerId, ev.messageId))
    .limit(1);
  if (!row) return "unknown";
  if (ev.kind === "delivered") {
    await db
      .update(mailSends)
      .set({ status: "delivered", deliveredAt: ev.at })
      .where(and(eq(mailSends.id, row.id), eq(mailSends.status, "sent")));
  } else if (ev.kind === "spam") {
    await markBounced(db, row, "spam", ev.at, now);
  } else if (ev.severity === "hard") {
    await markBounced(db, row, "hard", ev.at, now);
  } else {
    const next = afterFailure(row.attempts, now, row.deadline, true);
    await db
      .update(mailSends)
      .set({
        status: next.status,
        nextAttemptAt: next.nextAttemptAt,
        bounce: "soft",
        bouncedAt: ev.at,
        lastError: `Soft bounce: ${ev.description}`,
      })
      .where(
        and(
          eq(mailSends.id, row.id),
          inArray(mailSends.status, ["sent", "delivered"]),
        ),
      );
  }
  return "applied";
}

export type FixOutcome = "sent" | "failed" | "gone" | "invalid";

/**
 * Fix and send (§9.16): the corrected address is saved on the order (as a change by the person) or the enquiry, the
 * flag is cleared, the address is made active again with the provider, and the e-mail goes again to it.
 */
export async function fixAndSend(
  db: Db,
  transport: Transport,
  origin: string,
  id: number,
  address: string,
  by: string,
  now = new Date(),
): Promise<FixOutcome> {
  const to = address.trim();
  if (!isEmail(to)) return "invalid";
  const found = await logSend(db, id, now);
  if (!found?.row.canFix) return "gone";
  const { send } = found;
  const o = await orderOf(db, send.key);
  if (o) {
    let saved = await saveOrderVersioned(
      db,
      o.id,
      o.version,
      { email: to, emailBouncedAt: null },
      memberChange(by),
      now,
    );
    if (!saved.ok)
      saved = await saveOrderVersioned(
        db,
        o.id,
        saved.current.version,
        { email: to, emailBouncedAt: null },
        memberChange(by),
        now,
      );
    if (!saved.ok) return "failed";
  } else {
    const ref = aboutOf(send.key).enquiry;
    if (!ref) return "gone";
    await db
      .update(enquiries)
      .set({ email: to, emailBouncedAt: null })
      .where(eq(enquiries.reference, ref));
  }
  try {
    await transport.reactivate?.(to);
  } catch (e) {
    // Sending tells: an address still inactive is refused, and the row reads Bounced again.
    logError("reactivate", e);
  }
  return resend(db, transport, origin, send, to, now);
}
