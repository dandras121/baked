"use server";

import { redirect } from "next/navigation";
import { SITE_URL } from "@/app/layout";
import { connect, databaseUrl } from "@/db/client";
import { runDueJobs, runJobNow, runRepeatingJobs } from "@/db/jobs-repo";
import { processMail } from "@/db/mail-repo";
import { mailTransport } from "@/lib/mail/transport";
import { gateway } from "@/lib/payments";

/** One job now, whatever its time (§12; development and previews only — the page is removed from the live site). */
export async function runOne(form: FormData) {
  const name = String(form.get("job") ?? "");
  if (!databaseUrl()) return;
  const { db, close } = connect();
  let result: string;
  try {
    const r = await runJobNow(db, name, gateway());
    await processMail(db, mailTransport(), SITE_URL);
    result = r === null ? "failed" : String(r);
  } finally {
    await close();
  }
  redirect(`/dev/jobs?ran=${encodeURIComponent(name)}&result=${result}`);
}

/** What the scheduler's call does: the due daily jobs, the repeating jobs whose turn has come, the mail queue. */
export async function runTick() {
  if (!databaseUrl()) return;
  const { db, close } = connect();
  let count = 0;
  try {
    const due = await runDueJobs(db);
    const repeating = await runRepeatingJobs(db, gateway());
    await processMail(db, mailTransport(), SITE_URL);
    count = Object.keys(due).length + Object.keys(repeating).length;
  } finally {
    await close();
  }
  redirect(`/dev/jobs?ran=tick&result=${count}`);
}
