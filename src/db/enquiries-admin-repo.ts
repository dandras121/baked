// Enquiries in the admin (§9.10): the list, newest first with New and Replied on top, and its header numbers.
import { randomBytes, randomUUID } from "node:crypto";
import { and, count, desc, eq, like, min, ne, sql } from "drizzle-orm";
import { EMPTY_ENQUIRY } from "@/lib/bespoke";
import { conflictLine, type ChangedBy } from "@/lib/admin/versions";
import {
  ENQUIRY_TAG,
  type EnquiryFilter,
  type EnquiryStatus,
} from "@/lib/admin/enquiries";
import { fileStore } from "@/lib/storage";
import { PICTURES } from "@/lib/uploads/rules";
import type { connect } from "./client";
import { nextReference } from "./reference-repo";
import { enquiries, galleryPhotos, orders, uploads } from "./schema";
import { enquiryPictures } from "./upload-repo";

type Db = ReturnType<typeof connect>["db"];

export type EnquiryListRow = {
  reference: string;
  name: string;
  status: EnquiryStatus;
  createdAt: Date;
  answers: {
    occasion?: string;
    date?: string;
    flexible?: boolean;
    servings?: string;
    budget?: string;
  };
};

/** The list for one filter: All leaves possible spam out; `shown` rows (20, 40, …) and how many there are. */
export async function listEnquiries(
  db: Db,
  { filter, shown }: { filter: EnquiryFilter; shown: number },
) {
  const where =
    filter === "all"
      ? ne(enquiries.status, "spam")
      : eq(enquiries.status, filter);
  const [rows, [{ total }], [head], [{ spam }]] = await Promise.all([
    db
      .select({
        reference: enquiries.reference,
        name: enquiries.name,
        status: enquiries.status,
        createdAt: enquiries.createdAt,
        answers: enquiries.answers,
      })
      .from(enquiries)
      .where(where)
      .orderBy(
        sql`case when ${enquiries.status} in ('new', 'replied') then 0 else 1 end`,
        desc(enquiries.createdAt),
        desc(enquiries.id),
      )
      .limit(shown),
    db.select({ total: count() }).from(enquiries).where(where),
    db
      .select({ waiting: count(), oldest: min(enquiries.createdAt) })
      .from(enquiries)
      .where(eq(enquiries.status, "new")),
    db
      .select({ spam: count() })
      .from(enquiries)
      .where(eq(enquiries.status, "spam")),
  ]);
  return {
    rows: rows as EnquiryListRow[],
    total,
    waiting: head?.waiting ?? 0,
    oldest: head?.oldest ?? null,
    spam,
  };
}

/** The four drawn on 936:8383, aged as drawn (4 hours, 1 day, 3 days, 6 days); development seed only (CLAUDE.md §7). */
const SAMPLES = [
  {
    name: "Mairi Sinclair",
    email: "mairi@example.co.uk",
    status: "new",
    hours: 4,
    phone: "+447700900000",
    answers: {
      occasion: "Wedding",
      date: "2027-06-20",
      flexible: true,
      servings: "70 – 120",
      area: "West Lothian",
      venue: "Hopetoun House, EH30 9SL",
      budget: "£250 – 400",
      finish: "Buttercream",
      flavour: "Lemon & elderflower",
      dietary: ["No nuts"],
      dietaryConsent: true,
      callMe: true,
      anything:
        "Three tiers, ivory buttercream, sugar peonies in dusty pink. The venue is quite grand so nothing too playful.",
    },
  },
  {
    name: "Gordon Bell",
    email: "gordon@example.co.uk",
    status: "new",
    hours: 24,
    answers: {
      occasion: "Birthday",
      date: "2027-10-03",
      servings: "30",
      budget: "£120 – 180",
    },
  },
  {
    name: "Priya Shah",
    email: "priya@example.co.uk",
    status: "replied",
    hours: 72,
    answers: {
      occasion: "Christening",
      date: "2027-03-14",
      servings: "30",
      budget: "£150 – 200",
    },
  },
  {
    name: "Neil Ross",
    email: "neil@example.co.uk",
    status: "closed",
    hours: 144,
    answers: {
      occasion: "Corporate",
      date: "2027-11-02",
      servings: "60",
      budget: "£300+",
    },
  },
] as const;

export async function ensureSampleEnquiries(db: Db, now = new Date()) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(enquiries)
    .where(like(enquiries.formKey, "sample-%"));
  // Mairi was inspired by the Rosette wedding (936:8459), when the sample gallery has it.
  const [rosette] = await db
    .select({ id: galleryPhotos.id })
    .from(galleryPhotos)
    .where(eq(galleryPhotos.caption, "Rosette wedding · 2025"))
    .limit(1);
  if (n) {
    // Previews seeded by 9.8a have Mairi with four answers; 9.8b draws all of them (936:8459).
    const [mairi] = SAMPLES;
    await db
      .update(enquiries)
      .set({
        answers: {
          ...EMPTY_ENQUIRY,
          ...mairi.answers,
          name: undefined,
          email: undefined,
          phone: undefined,
        },
        callMe: true,
        phone: mairi.phone,
        inspiredPhotoId: rosette?.id ?? null,
      })
      .where(
        and(
          eq(enquiries.formKey, "sample-1"),
          sql`coalesce(${enquiries.answers}->>'finish', '') = ''`,
        ),
      );
    return 0;
  }
  for (const [i, e] of SAMPLES.entries()) {
    const at = new Date(now.getTime() - e.hours * 3_600_000);
    await db.insert(enquiries).values({
      reference: await nextReference(db, "E", at.getFullYear()),
      token: randomBytes(24).toString("base64url"),
      formKey: `sample-${i + 1}`,
      status: e.status,
      answers: {
        ...EMPTY_ENQUIRY,
        ...e.answers,
        name: undefined,
        email: undefined,
        phone: undefined,
      },
      name: e.name,
      email: e.email,
      phone: "phone" in e ? e.phone : null,
      callMe: "phone" in e,
      inspiredPhotoId: i === 0 ? (rosette?.id ?? null) : null,
      createdAt: at,
    });
  }
  return SAMPLES.length;
}

export type EnquiryRow = typeof enquiries.$inferSelect;

/** Enquiry detail (§9.10): the enquiry, its pictures, the Inspired photo, and the orders sent from the same e-mail. */
export async function enquiryDetail(db: Db, reference: string) {
  const [row] = await db
    .select()
    .from(enquiries)
    .where(eq(enquiries.reference, reference));
  if (!row) return null;
  const [pictures, [inspired], before] = await Promise.all([
    enquiryPictures(db, row.id),
    row.inspiredPhotoId
      ? db
          .select({
            caption: galleryPhotos.caption,
            src: galleryPhotos.imagePath,
          })
          .from(galleryPhotos)
          .where(eq(galleryPhotos.id, row.inspiredPhotoId))
      : [],
    row.email
      ? db
          .select({ number: orders.number })
          .from(orders)
          .where(sql`lower(${orders.email}) = lower(${row.email})`)
          .orderBy(desc(orders.createdAt))
          .limit(3)
      : [],
  ]);
  const [made] = row.orderId
    ? await db
        .select({ number: orders.number })
        .from(orders)
        .where(eq(orders.id, row.orderId))
    : [];
  return {
    row,
    /** The order it was turned into (§9.10: the detail links “Order BBL-…”). */
    order: made?.number ?? null,
    pictures: pictures.map((p) => ({ id: p.id, name: p.name })),
    // A photo Linda deleted keeps its caption; the thumbnail then shows the placeholder (§9.18).
    inspired:
      inspired ??
      (row.inspiredCaption
        ? { caption: row.inspiredCaption, src: null }
        : null),
    orderedBefore: before.map((o) => o.number),
  };
}

export type EnquiryMove = "replied" | "close" | "reopen" | "not-spam";

/**
 * A status change (§9.10, §7.3) with the version the page was drawn from (§9.1): Reply by email moves New to Replied
 * (and nothing else); Close keeps the status to go back to; Reopen goes back to it; Not spam moves possible spam to
 * New. Refused when the version is out of date or the move does not apply any more.
 */
export async function moveEnquiry(
  db: Db,
  id: number,
  seenVersion: number,
  move: EnquiryMove,
  by: ChangedBy,
  now = new Date(),
): Promise<
  | { ok: true; row: EnquiryRow }
  | { ok: false; row: EnquiryRow | null; line: string | null }
> {
  const [current] = await db
    .select()
    .from(enquiries)
    .where(eq(enquiries.id, id));
  if (!current) return { ok: false, row: null, line: null };
  if (current.version !== seenVersion)
    return {
      ok: false,
      row: current,
      line: conflictLine(current.changedBy, current.changedAt),
    };
  const s = current.status;
  const values =
    move === "replied" && s === "new"
      ? { status: "replied" }
      : move === "close" && (s === "new" || s === "replied")
        ? { status: "closed", statusBeforeClose: s }
        : move === "reopen" && s === "closed"
          ? {
              status: current.statusBeforeClose ?? "new",
              statusBeforeClose: null,
            }
          : move === "not-spam" && s === "spam"
            ? { status: "new" }
            : null;
  // Reply by email on a Replied enquiry changes nothing, and is no conflict either.
  if (!values) return { ok: false, row: current, line: null };
  const [row] = await db
    .update(enquiries)
    .set({
      ...values,
      version: sql`${enquiries.version} + 1`,
      changedBy: by,
      changedAt: now,
    })
    .where(and(eq(enquiries.id, id), eq(enquiries.version, seenVersion)))
    .returning();
  if (row) return { ok: true, row };
  const [newer] = await db.select().from(enquiries).where(eq(enquiries.id, id));
  return {
    ok: false,
    row: newer ?? null,
    line: newer ? conflictLine(newer.changedBy, newer.changedAt) : null,
  };
}

/** Saving the order took longer than someone else: the enquiry is already an order, or was closed meanwhile. */
export class EnquiryTaken extends Error {
  constructor(readonly line: string) {
    super(line);
  }
}

/**
 * Turn into an order, on Save (§9.6, §7.3): inside the order's own transaction the enquiry becomes Ordered and points
 * at the order. Only from New or Replied; otherwise the whole save is undone with who changed it and when.
 */
export async function claimEnquiry(
  tx: Parameters<Parameters<Db["transaction"]>[0]>[0],
  reference: string,
  orderId: number,
  by: ChangedBy,
  now: Date,
) {
  const [row] = await tx
    .update(enquiries)
    .set({
      status: "ordered",
      orderId,
      version: sql`${enquiries.version} + 1`,
      changedBy: by,
      changedAt: now,
    })
    .where(
      and(
        eq(enquiries.reference, reference),
        sql`${enquiries.status} in ('new', 'replied')`,
      ),
    )
    .returning({ id: enquiries.id });
  if (row) return row.id;
  const [current] = await tx
    .select()
    .from(enquiries)
    .where(eq(enquiries.reference, reference));
  throw new EnquiryTaken(
    current
      ? `${conflictLine(current.changedBy, current.changedAt).replace(/ — here is the new version$/, "")} — the enquiry is ${ENQUIRY_TAG[current.status as EnquiryStatus] ?? current.status} now, so nothing was saved.`
      : "That enquiry is gone — nothing was saved.",
  );
}

/**
 * The enquiry's pictures the order keeps (§9.6 sketch ← the pictures): copied, so the order's sketches stay when the
 * enquiry is deleted after 12 months (§10.10). A picture that cannot be read is left out.
 */
export async function copyEnquiryPictures(
  db: Db,
  enquiryId: number,
  ids: string[],
  orderId: number,
  now = new Date(),
) {
  const keep = new Set(ids);
  const store = fileStore(db);
  const rows = (await enquiryPictures(db, enquiryId)).filter((p) =>
    keep.has(p.id),
  );
  let copied = 0;
  for (const p of rows.slice(0, PICTURES.max)) {
    const [file, thumb] = await Promise.all([
      store.get(p.fileKey),
      store.get(p.thumbKey),
    ]);
    if (!file || !thumb) continue;
    const id = randomUUID();
    const fileKey = `order/${id}.jpg`;
    const thumbKey = `order/${id}-thumb.jpg`;
    await store.put(fileKey, file, "image/jpeg");
    await store.put(thumbKey, thumb, "image/jpeg");
    await db.insert(uploads).values({
      id,
      purpose: "order",
      formKey: randomUUID(),
      name: p.name,
      fileKey,
      thumbKey,
      bytes: p.bytes,
      width: p.width,
      height: p.height,
      orderId,
      attachedAt: now,
      createdAt: now,
    });
    copied += 1;
  }
  return copied;
}

/** The enquiry an order was made from (§9.6 “links back”), for Order detail. */
export async function enquiryForOrder(db: Db, orderId: number) {
  const [row] = await db
    .select({ reference: enquiries.reference })
    .from(enquiries)
    .where(eq(enquiries.orderId, orderId))
    .limit(1);
  return row?.reference ?? null;
}
