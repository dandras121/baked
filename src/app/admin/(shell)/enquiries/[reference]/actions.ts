"use server";

import { logError } from "@/lib/log";
import { headers } from "next/headers";
import { after } from "next/server";
import { SITE_URL } from "@/app/layout";
import { connect } from "@/db/client";
import {
  enquiryDetail,
  moveEnquiry,
  type EnquiryMove,
} from "@/db/enquiries-admin-repo";
import { queueEnquiryMails } from "@/db/enquiry-repo";
import { processMail } from "@/db/mail-repo";
import { EMPTY_ENQUIRY, type Enquiry } from "@/lib/bespoke";
import { memberChange } from "@/lib/admin/versions";
import { memberForSave } from "@/lib/admin/session";
import { londonDate } from "@/lib/london-time";
import { mailTransport } from "@/lib/mail/transport";

export type MoveResult =
  | { kind: "moved" }
  | { kind: "unchanged" }
  | { kind: "conflict"; line: string }
  | { kind: "signed-out" | "failed" };

/**
 * Reply by email, Close / Reopen, Not spam (§9.10, §7.3) — the Owner only, with the version the page was drawn from
 * (§9.1). Not spam sends the New enquiry alert and e-mail 6 then, at once.
 */
export async function moveEnquiryAction(
  reference: string,
  seenVersion: number,
  move: EnquiryMove,
): Promise<MoveResult> {
  const member = await memberForSave("owner");
  if (!member) return { kind: "signed-out" };
  const { db, close } = connect();
  try {
    const d = await enquiryDetail(db, reference);
    if (!d) return { kind: "failed" };
    const now = new Date();
    const done = await moveEnquiry(
      db,
      d.row.id,
      seenVersion,
      move,
      memberChange(member.name),
      now,
    );
    if (!done.ok)
      return done.line
        ? { kind: "conflict", line: done.line }
        : { kind: "unchanged" };
    if (move === "not-spam") {
      const r = done.row;
      const enquiry: Enquiry = {
        ...EMPTY_ENQUIRY,
        ...(r.answers as Partial<Enquiry>),
        name: r.name,
        email: r.email ?? "",
        phone: r.phone ?? "",
      };
      await queueEnquiryMails(
        db,
        {
          reference: r.reference,
          token: r.token,
          enquiry,
          phone: r.phone,
          pictures: d.pictures.length,
          inspired: d.inspired?.caption ?? null,
        },
        londonDate(now),
        now,
      );
      sendNow(await origin());
    }
    return { kind: "moved" };
  } catch (e) {
    logError("enquiry move", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

async function origin() {
  if (process.env.SITE_URL) return SITE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return SITE_URL;
  const proto =
    h.get("x-forwarded-proto") ??
    (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** The e-mails go right after the answer, as when the enquiry is sent. */
function sendNow(site: string) {
  after(async () => {
    const { db, close } = connect();
    try {
      await processMail(db, mailTransport(), site);
    } catch (e) {
      logError("enquiry mail", e);
    } finally {
      await close();
    }
  });
}
