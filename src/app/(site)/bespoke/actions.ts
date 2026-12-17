"use server";

import { logError } from "@/lib/log";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SITE_URL } from "@/app/layout";
import { connect, databaseUrl } from "@/db/client";
import { connectionKey, takeFormSend } from "@/db/contact-repo";
import { saveEnquiry } from "@/db/enquiry-repo";
import { processMail } from "@/db/mail-repo";
import { getSiteSettings } from "@/db/site-settings";
import {
  cleanEnquiry,
  ENQUIRY_COPY,
  hardErrors,
  missing,
  type EnquiryErrors,
  type MissingKey,
} from "@/lib/bespoke";
import { cleanFlowEnquiry, flowErrors } from "@/lib/bespoke-flow";
import { CONTACT } from "@/lib/contact";
import { londonDate } from "@/lib/london-time";
import { mailTransport } from "@/lib/mail/transport";
import { sentToken } from "@/lib/sent-token";

export type EnquiryState = {
  errors: EnquiryErrors;
  /** The answers still missing when “send it anyway” was not chosen (K). */
  missing: MissingKey[];
  /** Under the button: the send limit or a failed send (§10.8, §10.9). */
  notice: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function clientAddress() {
  const h = await headers();
  return (
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    "unknown"
  );
}

/**
 * Send my enquiry (§7.1): the checks that can never be skipped, then the missing answers (unless “send it anyway”),
 * the send limit, the stored enquiry and Linda's alert; then `/bespoke/sent`. A filled honeypot looks sent and is kept
 * as possible spam.
 */
export async function sendEnquiry(
  _previous: EnquiryState,
  form: FormData,
): Promise<EnquiryState> {
  const settings = await getSiteSettings();
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(String(form.get("enquiry") ?? "{}"));
  } catch {
    // An empty enquiry is checked like any other.
  }
  const enquiry = cleanEnquiry(raw, settings?.bespokeMinimumPence ?? 16000);
  const spam = !!String(form.get(CONTACT.honeypot) ?? "").trim();
  const now = new Date();
  const today = londonDate(now);
  const errors = spam ? {} : hardErrors(enquiry, today);
  if (Object.keys(errors).length) return { errors, missing: [], notice: null };
  const gaps = missing(enquiry);
  const anyway = form.get("sendAnyway") === "1" && !!enquiry.phone.trim();
  if (!spam && gaps.length && !anyway)
    return { errors: {}, missing: gaps, notice: null };

  const given = String(form.get("formKey") ?? "");
  const formKey = UUID.test(given) ? given : crypto.randomUUID();
  const inspired = Number(form.get("inspired")) || null;
  let pictures: string[] = [];
  try {
    const list = JSON.parse(String(form.get("pictures") ?? "[]"));
    if (Array.isArray(list)) pictures = list.map(String).slice(0, 3);
  } catch {
    // No pictures.
  }
  if (!databaseUrl() || !settings)
    return { errors: {}, missing: [], notice: ENQUIRY_COPY.failed };
  const { db, close } = connect();
  let reference = "";
  try {
    if (
      !spam &&
      !(await takeFormSend(
        db,
        "bespoke",
        connectionKey(await clientAddress()),
        now,
      ))
    )
      return {
        errors: {},
        missing: [],
        notice: ENQUIRY_COPY.rateLimit(settings.email),
      };
    reference = (
      await saveEnquiry(
        db,
        { enquiry, inspiredId: inspired, formKey, spam, pictures },
        today,
        now,
      )
    ).reference;
    if (!spam)
      await processMail(db, mailTransport(), SITE_URL, now).catch((e) =>
        logError("enquiry mail", e),
      );
  } catch (error) {
    logError("bespoke enquiry", error);
    return { errors: {}, missing: [], notice: ENQUIRY_COPY.failed };
  } finally {
    await close();
  }
  redirect(
    `/bespoke/sent?ref=${encodeURIComponent(reference)}&t=${sentToken(`bespoke:${reference}`)}`,
  );
}

/**
 * Send it to Linda (the new flow, slice B8b): the same path as the form — the checks that can never be skipped, the
 * send limit, the stored enquiry, Linda's alert and e-mail 6, then `/bespoke/sent`. Nothing is missing-checked: the
 * summary may be sent with open answers (note 1893:14777), kept as “sent with gaps”.
 */
export async function sendFlowEnquiry(input: {
  details: unknown;
  formKey: string;
  pictures: string[];
  inspired: number | null;
  honeypot: string;
}): Promise<{ notice: string }> {
  const settings = await getSiteSettings();
  const enquiry = cleanFlowEnquiry(input.details);
  const spam = !!String(input.honeypot ?? "").trim();
  const now = new Date();
  const today = londonDate(now);
  if (!spam) {
    const errors = flowErrors(enquiry, today);
    const first = Object.values(errors)[0];
    if (first) return { notice: first };
  }
  const formKey = UUID.test(String(input.formKey))
    ? input.formKey
    : crypto.randomUUID();
  const pictures = Array.isArray(input.pictures)
    ? input.pictures.map(String).slice(0, 3)
    : [];
  const inspired = Number(input.inspired) || null;
  if (!databaseUrl() || !settings) return { notice: ENQUIRY_COPY.failed };
  const { db, close } = connect();
  let reference = "";
  try {
    if (
      !spam &&
      !(await takeFormSend(
        db,
        "bespoke",
        connectionKey(await clientAddress()),
        now,
      ))
    )
      return { notice: ENQUIRY_COPY.rateLimit(settings.email) };
    reference = (
      await saveEnquiry(
        db,
        { enquiry, inspiredId: inspired, formKey, spam, pictures },
        today,
        now,
      )
    ).reference;
    if (!spam)
      await processMail(db, mailTransport(), SITE_URL, now).catch((e) =>
        logError("enquiry mail", e),
      );
  } catch (error) {
    logError("bespoke flow enquiry", error);
    return { notice: ENQUIRY_COPY.failed };
  } finally {
    await close();
  }
  redirect(
    `/bespoke/sent?ref=${encodeURIComponent(reference)}&t=${sentToken(`bespoke:${reference}`)}`,
  );
}
