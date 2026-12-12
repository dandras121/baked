// The staging site (slice 11.1, Bohoka 2026-12-11 1A–5A): its own Vercel project and its own London database, built
// like the live site (VERCEL_ENV=production, so the jobs run every minute) but marked with BBL_STAGING=1. There it
// is never indexed, takes Stripe test cards only (src/lib/payments.ts), writes only to the addresses in
// BBL_MAIL_ONLY_TO, has the sample catalogue, and keeps the developer pages for a signed-in admin.

export const isStaging = (env: NodeJS.ProcessEnv = process.env) =>
  env.BBL_STAGING === "1";

/** The addresses BBL_MAIL_ONLY_TO names (comma or space separated), in lower case; empty when it is not set. */
export function mailOnlyTo(env: NodeJS.ProcessEnv = process.env): string[] {
  return (env.BBL_MAIL_ONLY_TO ?? "")
    .split(/[\s,;]+/)
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Whether an e-mail may leave for this address. With BBL_MAIL_ONLY_TO set, only the addresses it names; on staging
 * nothing else ever leaves, so without the list every e-mail stays in the outbox. Elsewhere every address may.
 */
export function mayWriteTo(
  address: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const only = mailOnlyTo(env);
  if (only.length) {
    const bare = (address.match(/<([^>]+)>/)?.[1] ?? address)
      .trim()
      .toLowerCase();
    return only.includes(bare);
  }
  return !isStaging(env);
}

/**
 * Whether this minute's tick does its work (11.1, Bohoka 2B: staging on Neon Free). With BBL_TICK_EVERY=N only every
 * Nth minute touches the database, so a free database can still rest between calls (it sleeps after 5 idle minutes;
 * awake all month it would run out of its 100 compute hours in about 17 days). Unset: every minute.
 */
export function tickTurn(
  now = new Date(),
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const every = Number(env.BBL_TICK_EVERY);
  if (!Number.isInteger(every) || every <= 1) return true;
  return Math.floor(now.getTime() / 60_000) % every === 0;
}
