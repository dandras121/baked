"use server";

import { logError } from "@/lib/log";
import { SITE_URL } from "@/app/layout";
import { sendTestMail } from "@/db/admin-emails-repo";
import { fixAndSend } from "@/db/bounce-repo";
import { connect } from "@/db/client";
import { readLog, sendAgain, type LogRow } from "@/db/email-log-repo";
import { updateMailSettings } from "@/db/mail-settings-repo";
import {
  checkEmailTexts,
  isSwitchKey,
  type EmailTextErrors,
  type EmailTexts,
  type SwitchKey,
} from "@/lib/admin/emails";
import { memberForSave } from "@/lib/admin/session";
import { mailTransport } from "@/lib/mail/transport";

type Simple = { kind: "saved" | "signed-out" | "failed" };

/** A switch saves at once (§9.16); turning one back on sends nothing late (§11.5). Owner only. */
export async function setEmailSwitchAction(
  key: SwitchKey,
  on: boolean,
): Promise<Simple> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  if (!isSwitchKey(key) || typeof on !== "boolean") return { kind: "failed" };
  const { db, close } = connect();
  try {
    await updateMailSettings(db, { [key]: on });
    return { kind: "saved" };
  } catch (e) {
    logError("email switch", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

export type SaveTextsOutcome =
  Simple | { kind: "invalid"; errors: EmailTextErrors };

/** Sign-off and the “A year later” note · Save (§9.16, §11.5): from the next e-mail on. */
export async function saveEmailTextsAction(
  t: EmailTexts,
): Promise<SaveTextsOutcome> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  const r = checkEmailTexts(t ?? { signOff: "", yearNote: "" });
  if (!r.ok) return { kind: "invalid", errors: r.errors };
  const { db, close } = connect();
  try {
    await updateMailSettings(db, r.value);
    return { kind: "saved" };
  } catch (e) {
    logError("email texts", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

export type TestOutcome =
  { kind: "sent"; to: string } | { kind: "signed-out" | "failed" };

/** Send me a test (§9.16): the chosen e-mail with sample data, “[Test] ” subject, to the signed-in person. */
export async function sendTestAction(id: string): Promise<TestOutcome> {
  const member = await memberForSave("owner");
  if (!member) return { kind: "signed-out" };
  const { db, close } = connect();
  try {
    const r = await sendTestMail(
      db,
      mailTransport(),
      SITE_URL,
      String(id),
      member.email,
    );
    return r === "sent"
      ? { kind: "sent", to: member.email }
      : { kind: "failed" };
  } catch (e) {
    logError("test e-mail", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

export type AgainOutcome =
  { kind: "sent" | "gone" | "failed"; log: LogRow[] } | { kind: "signed-out" };

/** Send again (§9.16): the same e-mail to the same address, logged as its own send; the log comes back fresh. */
export async function sendAgainAction(id: number): Promise<AgainOutcome> {
  if (!(await memberForSave("owner"))) return { kind: "signed-out" };
  const { db, close } = connect();
  try {
    let kind: "sent" | "gone" | "failed";
    try {
      kind = await sendAgain(db, mailTransport(), SITE_URL, Number(id));
    } catch (e) {
      logError("send again", e);
      kind = "failed";
    }
    return { kind, log: await readLog(db) };
  } finally {
    await close();
  }
}

export type FixOutcome =
  | { kind: "sent" | "gone" | "failed"; log: LogRow[] }
  | { kind: "invalid" | "signed-out" };

/** Fix and send (§9.16): the corrected address on the order or enquiry, the e-mail again to it; the log comes back. */
export async function fixAndSendAction(
  id: number,
  address: string,
): Promise<FixOutcome> {
  const member = await memberForSave("owner");
  if (!member) return { kind: "signed-out" };
  const { db, close } = connect();
  try {
    let kind: "sent" | "gone" | "failed" | "invalid";
    try {
      kind = await fixAndSend(
        db,
        mailTransport(),
        SITE_URL,
        Number(id),
        String(address ?? ""),
        member.name,
      );
    } catch (e) {
      logError("fix and send", e);
      kind = "failed";
    }
    if (kind === "invalid") return { kind };
    return { kind, log: await readLog(db) };
  } finally {
    await close();
  }
}
