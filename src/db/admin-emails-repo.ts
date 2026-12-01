// Settings → Emails (§9.16): Send me a test. The test goes through the same queue and sender as a real e-mail, so it
// looks exactly like one, but under a `test:` key with sample data: never an order's, never in the send log.
import { eq } from "drizzle-orm";
import { TEST_SENDS, testKey } from "@/lib/admin/emails";
import type { Transport } from "@/lib/mail/transport";
import type { connect } from "./client";
import { processMail, queueMail } from "./mail-repo";
import { mailSends } from "./schema";

type Db = ReturnType<typeof connect>["db"];

/** Sends the chosen e-mail with sample data to `to` now; “sent”, “failed”, or “unknown” for an id not offered. */
export async function sendTestMail(
  db: Db,
  transport: Transport,
  origin: string,
  id: string,
  to: string,
  now = new Date(),
): Promise<"sent" | "failed" | "unknown"> {
  const row = TEST_SENDS.find((r) => r.id === id);
  if (!row?.test) return "unknown";
  const key = testKey(id, now.getTime());
  await queueMail(
    db,
    {
      key,
      template: row.test.template,
      data: { ...row.test.data, test: true },
      to,
      // Never the broadcast stream: a test is not marketing, whatever it shows.
      stream: "transactional",
      deadline: new Date(now.getTime() + 10 * 60_000),
    },
    now,
  );
  await processMail(db, transport, origin, now);
  const [sent] = await db
    .select({ status: mailSends.status })
    .from(mailSends)
    .where(eq(mailSends.key, key));
  return sent?.status === "sent" ? "sent" : "failed";
}
