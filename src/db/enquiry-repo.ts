// Bespoke enquiries (§7.1): kept with a BBL-YYYY-E-NNNN reference (§10.7) and a token for the read-only page (§7.2).
// One per form key, so a repeated press or a retry returns the same reference. Linda gets “New enquiry” (§8.3);
// a filled honeypot is kept as possible spam, with no e-mail at all.
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  dateAnswer,
  enquiryEmailRows,
  missing,
  type Enquiry,
} from "@/lib/bespoke";
import { flowEmailRows, flowWithGaps, isFlowAnswers } from "@/lib/bespoke-flow";
import type { CalendarDate } from "@/lib/london-time";
import { toE164 } from "@/lib/phone";
import type { connect } from "./client";
import { queueMail } from "./mail-repo";
import { nextReference } from "./reference-repo";
import { enquiries, galleryPhotos, uploads } from "./schema";
import { attachPictures } from "./upload-repo";
import { readSettings } from "./settings-repo";

type Db = ReturnType<typeof connect>["db"];

export { nextReference };

/** A showing gallery photo for the “Inspired by” card (§7.1); an unknown or hidden id is ignored. */
export async function inspiredPhoto(db: Db, id: number) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const [p] = await db
    .select()
    .from(galleryPhotos)
    .where(eq(galleryPhotos.id, id));
  return p && p.showing ? p : null;
}

/** Linda's alert line: servings, budget, a call, or how to reach them without an e-mail. */
function alertDetail(e: Enquiry, phone: string | null, pictures: number) {
  return [
    e.servings && `Serves ${e.servings.toLowerCase()}`,
    e.budget && `budget ${e.budget}`,
    e.callMe && "they would like a phone call",
    pictures === 1 && "1 picture",
    pictures > 1 && `${pictures} pictures`,
    !e.email.trim() && phone && `no e-mail — ring ${phone}`,
  ]
    .filter(Boolean)
    .join(" · ")
    .replace(/^./, (c) => c.toUpperCase())
    .concat(".");
}

/** Sent with gaps (§7.1 “send it anyway”; the new flow: Not sure yet or the budget left open). */
const sentWithGaps = (e: Enquiry) =>
  isFlowAnswers(e) ? flowWithGaps(e) : missing(e).length > 0;

/**
 * Linda's “New enquiry” alert (§8.3) and e-mail 6 (§8.2; only with an e-mail address), once per reference: when the
 * enquiry is sent, or when Linda marks a possible-spam one Not spam (§9.10).
 */
export async function queueEnquiryMails(
  db: Db,
  v: {
    reference: string;
    token: string;
    enquiry: Enquiry;
    phone: string | null;
    pictures: number;
    inspired: string | null;
  },
  today: CalendarDate,
  now = new Date(),
) {
  const e = v.enquiry;
  await queueMail(
    db,
    {
      key: `alert:enquiry:${v.reference}`,
      template: "alert",
      data: {
        kind: "new-enquiry",
        view: {
          reference: v.reference,
          occasion: e.occasion || "Occasion not answered",
          date: e.date || null,
          today,
          detail: `${alertDetail(e, v.phone, v.pictures)} When: ${dateAnswer(e, today)}.`,
        },
      },
      to: (await readSettings(db)).email,
      replyTo: e.email.trim() || null,
    },
    now,
  );
  if (e.email.trim())
    await queueMail(
      db,
      {
        key: `enquiry:${v.reference}:6`,
        template: "enquiry-received",
        data: {
          view: {
            reference: v.reference,
            token: v.token,
            rows: isFlowAnswers(e)
              ? flowEmailRows(e, dateAnswer(e, today), v.pictures, v.inspired)
              : enquiryEmailRows(e, today, v.pictures, v.inspired),
            callMe: e.callMe,
            withGaps: sentWithGaps(e),
          },
        },
        to: e.email.trim(),
      },
      now,
    );
}

export async function saveEnquiry(
  db: Db,
  input: {
    enquiry: Enquiry;
    inspiredId: number | null;
    formKey: string;
    spam: boolean;
    /** The ids of this form's uploaded pictures, in order (at most three are attached). */
    pictures?: string[];
  },
  today: CalendarDate,
  now = new Date(),
): Promise<{ reference: string; token: string; email: string | null }> {
  const [same] = await db
    .select()
    .from(enquiries)
    .where(eq(enquiries.formKey, input.formKey));
  if (same)
    return { reference: same.reference, token: same.token, email: same.email };
  const e = input.enquiry;
  const phone = e.phone.trim() ? toE164(e.phone) : null;
  const inspired = input.inspiredId
    ? await inspiredPhoto(db, input.inspiredId)
    : null;
  const saved = await db.transaction(async (tx) => {
    const reference = await nextReference(tx, "E", Number(today.slice(0, 4)));
    const token = randomBytes(24).toString("base64url");
    // The answers without the contact, which has its own columns.
    const answers: Partial<Enquiry> = { ...e };
    delete answers.name;
    delete answers.email;
    delete answers.phone;
    const [row] = await tx
      .insert(enquiries)
      .values({
        reference,
        token,
        formKey: input.formKey,
        status: input.spam ? "spam" : "new",
        answers,
        withGaps: sentWithGaps(e),
        callMe: e.callMe,
        name: e.name.trim(),
        email: e.email.trim() || null,
        phone,
        inspiredPhotoId: inspired?.id ?? null,
        createdAt: now,
      })
      .returning({ id: enquiries.id });
    const pictures = await attachPictures(
      tx,
      input.pictures ?? [],
      input.formKey,
      { enquiryId: row.id },
      now,
    );
    return { reference, token, pictures };
  });
  if (!input.spam)
    await queueEnquiryMails(
      db,
      {
        reference: saved.reference,
        token: saved.token,
        enquiry: e,
        phone,
        pictures: saved.pictures,
        inspired: inspired?.caption ?? null,
      },
      today,
      now,
    );
  return {
    reference: saved.reference,
    token: saved.token,
    email: e.email.trim() || null,
  };
}

/** Your enquiry (§7.2): the link works for 12 months from sending; a possible-spam one never had a link. */
export async function enquiryByToken(db: Db, token: string, now = new Date()) {
  if (!/^[\w-]{20,64}$/.test(token)) return null;
  const [row] = await db
    .select()
    .from(enquiries)
    .where(eq(enquiries.token, token));
  if (!row || row.status === "spam") return null;
  const expires = new Date(row.createdAt);
  expires.setUTCFullYear(expires.getUTCFullYear() + 1);
  if (now >= expires) return null;
  const pictures = await db
    .select({ id: uploads.id })
    .from(uploads)
    .where(eq(uploads.enquiryId, row.id));
  const [inspired] = row.inspiredPhotoId
    ? await db
        .select({
          caption: galleryPhotos.caption,
          src: galleryPhotos.imagePath,
        })
        .from(galleryPhotos)
        .where(eq(galleryPhotos.id, row.inspiredPhotoId))
    : [];
  // A photo Linda deleted keeps its caption here; its thumbnail shows the placeholder (§9.18).
  const kept = row.inspiredCaption
    ? { caption: row.inspiredCaption, src: null }
    : null;
  return {
    ...row,
    pictures: pictures.length,
    inspired: inspired ?? kept,
  };
}
