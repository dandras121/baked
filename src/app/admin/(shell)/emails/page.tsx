import type { Metadata } from "next";
import { connection } from "next/server";
import { EmailsScreen } from "@/components/admin/emails/emails-screen";
import { connect, databaseUrl } from "@/db/client";
import { readLog } from "@/db/email-log-repo";
import { readMailSettings } from "@/db/mail-settings-repo";
import { readSettings } from "@/db/settings-repo";
import { requireMember } from "@/lib/admin/session";
import { sendingStatus } from "@/lib/mail/sending-status";

export const metadata: Metadata = { title: "Emails" };
export const instant = false;

/** When this page was asked for: the form's key, so every visit starts from the saved values. */
const visitStamp = () => Date.now();

// Emails (§9.16; 962:9022, phone 965:9062) — Owner only.
export default async function Page() {
  await connection();
  await requireMember("owner");
  if (!databaseUrl()) return null;
  const visit = visitStamp();
  const { db, close } = connect();
  try {
    const [mail, settings, sending, log] = await Promise.all([
      readMailSettings(db),
      readSettings(db),
      sendingStatus(),
      readLog(db),
    ]);
    return (
      <EmailsScreen
        key={visit}
        switches={{
          onTheDay: mail.onTheDay,
          collectionDay: mail.collectionDay,
          dailyList: mail.dailyList,
          yearLater: mail.yearLater,
          thankYou: mail.thankYou,
        }}
        texts={{ signOff: mail.signOff, yearNote: mail.yearNote }}
        replyTo={settings.email}
        sending={sending}
        log={log}
      />
    );
  } finally {
    await close();
  }
}
