import { NextResponse } from "next/server";
import { SITE_URL } from "@/app/layout";
import { connect, databaseUrl } from "@/db/client";
import { runDueJobs, runRepeatingJobs } from "@/db/jobs-repo";
import { processMail } from "@/db/mail-repo";
import { mailTransport } from "@/lib/mail/transport";
import { gateway } from "@/lib/payments";
import { tickTurn } from "@/lib/staging";

/**
 * GET /api/jobs/tick (§12, Bohoka 2026-12-08 „A”): the one address a scheduler calls, every minute. Each call runs
 * the daily jobs that are due today (London time) and not yet done — so a missed morning is caught up by the first
 * call after it —, the repeating jobs whose turn has come (reconciliation 10 min, dead links 15 min, idle drafts
 * hourly), then the mail queue. `Authorization: Bearer {CRON_SECRET}`; anyone else gets 401.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  if (!databaseUrl()) return NextResponse.json({ skipped: "no database" });
  // Staging on a free database: only every BBL_TICK_EVERY-th minute (src/lib/staging.ts).
  if (!tickTurn()) return NextResponse.json({ skipped: "not this minute" });
  const { db, close } = connect();
  try {
    const jobs = await runDueJobs(db);
    const repeating = await runRepeatingJobs(db, gateway());
    const mail = await processMail(db, mailTransport(), SITE_URL);
    // A job that failed answers 500, so the host's error alerts see it (11.1, Bohoka 3A); the others still ran.
    const failed = [...Object.values(jobs), ...Object.values(repeating)].some(
      (r) => r === null,
    );
    return NextResponse.json(
      { jobs, repeating, mail },
      { status: failed ? 500 : 200 },
    );
  } finally {
    await close();
  }
}
