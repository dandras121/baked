import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { connection } from "next/server";
import { connect, databaseUrl } from "@/db/client";
import { JOBS, REPEATING } from "@/db/jobs-repo";
import { jobRuns, jobState } from "@/db/schema";
import { londonDate } from "@/lib/london-time";
import styles from "./jobs.module.css";
import { runOne, runTick } from "./actions";

export const instant = false;
export const metadata: Metadata = { title: "Jobs — Baked by Linda" };

const when = (d: Date | null) =>
  d
    ? new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }).format(d)
    : "never";

const WHAT: Record<string, string> = {
  "google-reviews": "Google reviews and the score (§11.4)",
  "stale-uploads": "Uploads never attached after 24 hours",
  "stale-waiting-changes":
    "Waiting changes unpaid after the order's date (§9.7)",
  "clear-allergy-notes":
    "Allergy notes and dietary answers 90 days after the last handover (§10.10)",
  "old-orders": "Orders 6 years after their date, with all kept with them",
  "old-enquiries": "Enquiries not ordered after 12 months; spam after 30 days",
  "old-complaints":
    "Complaints: spam after 30 days; without an order after 6 years",
  "abandoned-drafts": "Abandoned drafts 30 days after their last activity",
  "contact-messages":
    "Contact messages after 30 days; limit counts after a day",
  "spent-records": "Status-check counts, ended sign-in codes and sessions",
  "expired-invites": "Team invites nobody used, 30 days after the link ran out",
  "send-log": "The send log after 30 days (kept records keep their keys)",
  "daily-list": "E-mail 4, today's list to the team",
  "on-the-day": "E-mails 3 / 3b for today's orders",
  "two-days-before": "E-mail 2 for orders two days away",
  "year-later": "E-mail 5, a year later",
  "thank-you": "E-mail 18, thank you and a review",
  reconcile: "Reconciliation with Stripe (the last 48 hours)",
  "close-dead-links": "Cancel the payments nobody can pay any more",
  "idle-drafts": "Drafts idle for 24 hours → abandoned",
};

/** §12's jobs with their last run, each with Run now; and the scheduler's own call (development and previews). */
export default async function Page({ searchParams }: PageProps<"/dev/jobs">) {
  await connection();
  const q = await searchParams;
  if (!databaseUrl()) return <p>No database.</p>;
  const today = londonDate(new Date());
  const { db, close } = connect();
  let states: (typeof jobState.$inferSelect)[] = [];
  let done = new Set<string>();
  try {
    states = await db.select().from(jobState);
    done = new Set(
      (await db.select().from(jobRuns).where(eq(jobRuns.day, today))).map(
        (r) => r.job,
      ),
    );
  } finally {
    await close();
  }
  const state = new Map(states.map((s) => [s.job, s]));
  const rows = [
    ...JOBS.map((j) => ({
      name: j.name,
      when: `Daily ${String(j.hour).padStart(2, "0")}:00`,
      today: done.has(j.name) ? "done today" : "not yet today",
    })),
    ...REPEATING.map((j) => ({
      name: j.name,
      when:
        j.everyMinutes === 60
          ? "Every hour"
          : `Every ${j.everyMinutes} minutes`,
      today: "",
    })),
  ];
  return (
    <main className={styles.page}>
      <h1>Jobs</h1>
      <p className={styles.lead}>
        The automatic jobs of §12, in London time. The scheduler calls{" "}
        <code>/api/jobs/tick</code> every minute; each call runs the daily jobs
        that are due and not yet done today, the repeating jobs whose turn has
        come, then the mail queue. Run now runs one job at once, whatever its
        time (a daily job is not marked done by it).
      </p>
      {q.ran ? (
        <p role="status" className={styles.notice}>
          {q.ran === "tick"
            ? `The tick ran ${q.result} job(s).`
            : q.result === "failed"
              ? `${q.ran} failed — see its error below.`
              : `${q.ran} ran: ${q.result}.`}
        </p>
      ) : null}
      <form action={runTick}>
        <button type="submit" className={styles.button}>
          Run the tick now
        </button>
      </form>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Job</th>
            <th scope="col">When</th>
            <th scope="col">Last run</th>
            <th scope="col">Result</th>
            <th scope="col">
              <span className="visually-hidden">Run</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const s = state.get(r.name);
            return (
              <tr key={r.name} data-job={r.name}>
                <th scope="row">
                  {r.name}
                  <span className={styles.meta}>{WHAT[r.name]}</span>
                </th>
                <td>
                  {r.when}
                  {r.today ? (
                    <span className={styles.meta}>{r.today}</span>
                  ) : null}
                </td>
                <td>{when(s?.startedAt ?? null)}</td>
                <td>
                  {s?.error && (!s.finishedAt || s.errorAt! >= s.finishedAt) ? (
                    <span className={styles.error}>
                      Failed {when(s.errorAt)}: {s.error}
                    </span>
                  ) : s?.finishedAt ? (
                    `${s.result ?? 0} · finished ${when(s.finishedAt)}`
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  <form action={runOne}>
                    <input type="hidden" name="job" value={r.name} />
                    <button
                      type="submit"
                      className={styles.button}
                      aria-label={`Run ${r.name} now`}
                    >
                      Run now
                    </button>
                  </form>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </main>
  );
}
