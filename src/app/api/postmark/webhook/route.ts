import { NextResponse } from "next/server";
import { SITE_URL } from "@/app/layout";
import { applyMailEvent } from "@/db/bounce-repo";
import { connect, databaseUrl } from "@/db/client";
import { processMail } from "@/db/mail-repo";
import { readPostmarkEvent, webhookAllowed } from "@/lib/mail/bounces";
import { mailTransport } from "@/lib/mail/transport";

/**
 * POST /api/postmark/webhook (§8.4): Postmark's Delivery, Bounce and SpamComplaint answers, locked with HTTP basic
 * auth (POSTMARK_WEBHOOK_USER / POSTMARK_WEBHOOK_PASSWORD in the webhook's URL). An answer about a send this site
 * does not know is accepted and ignored, so Postmark does not retry it; the alert a bounce raises goes at once.
 */
export async function POST(req: Request) {
  if (!webhookAllowed(req.headers.get("authorization")))
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const event = readPostmarkEvent(await req.json().catch(() => null));
  if (!event) return NextResponse.json({ received: true, ignored: true });
  if (!databaseUrl())
    return NextResponse.json({ error: "No database" }, { status: 503 });
  const { db, close } = connect();
  try {
    const result = await applyMailEvent(db, event);
    if (result === "applied")
      await processMail(db, mailTransport(), SITE_URL);
    return NextResponse.json({ received: true, result });
  } finally {
    await close();
  }
}
