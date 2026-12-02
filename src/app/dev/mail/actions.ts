"use server";

import { redirect } from "next/navigation";
import { SITE_URL } from "@/app/layout";
import { applyMailEvent } from "@/db/bounce-repo";
import { connect, databaseUrl } from "@/db/client";
import { processMail } from "@/db/mail-repo";
import { mailSends } from "@/db/schema";
import type { MailEvent } from "@/lib/mail/bounces";
import { mailTransport } from "@/lib/mail/transport";
import { eq } from "drizzle-orm";

const ANSWERS = ["delivered", "soft", "hard", "spam"] as const;

/**
 * The outbox stands in for Postmark (§8.4), so its answers can be tried: Delivered, a soft or a hard bounce, a spam
 * complaint — handled exactly as the webhook handles Postmark's. Only while e-mails stay in the outbox.
 */
export async function answerAction(form: FormData) {
  const id = Number(form.get("id"));
  const what = String(form.get("what")) as (typeof ANSWERS)[number];
  if (
    mailTransport().name !== "outbox" ||
    !databaseUrl() ||
    !ANSWERS.includes(what)
  )
    return;
  const { db, close } = connect();
  try {
    const [row] = await db
      .select({ providerId: mailSends.providerId })
      .from(mailSends)
      .where(eq(mailSends.id, id));
    if (!row?.providerId) return;
    const now = new Date();
    // Outbox ids made in the same millisecond (before 9.7d) can repeat: this send gets its own first.
    const messageId = `${row.providerId.replace(/~\d+$/, "")}~${id}`;
    await db
      .update(mailSends)
      .set({ providerId: messageId })
      .where(eq(mailSends.id, id));
    const ev: MailEvent =
      what === "delivered"
        ? { kind: "delivered", messageId, at: now }
        : what === "spam"
          ? { kind: "spam", messageId, at: now }
          : {
              kind: "bounce",
              messageId,
              severity: what,
              at: now,
              description:
                what === "hard"
                  ? "Unknown user (outbox)"
                  : "Mailbox full (outbox)",
            };
    await applyMailEvent(db, ev, now);
    await processMail(db, mailTransport(), SITE_URL, now);
  } finally {
    await close();
  }
  redirect(`/dev/mail?id=${id}`);
}
