// Enquiries in the admin (§9.10): the list, newest first with New and Replied on top, and its header numbers.
import { randomBytes } from "node:crypto";
import { count, desc, eq, like, min, ne, sql } from "drizzle-orm";
import { EMPTY_ENQUIRY } from "@/lib/bespoke";
import type { EnquiryFilter, EnquiryStatus } from "@/lib/admin/enquiries";
import type { connect } from "./client";
import { nextReference } from "./reference-repo";
import { enquiries } from "./schema";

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
    answers: {
      occasion: "Wedding",
      date: "2027-06-20",
      servings: "70 – 120",
      budget: "£250 – 400",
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
  if (n) return 0;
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
      createdAt: at,
    });
  }
  return SAMPLES.length;
}
