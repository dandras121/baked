// Complaints in the admin (§9.10, §7.5) and the stored website message (§8.3): read-only, Owner only.
import { count, desc, eq, like } from "drizzle-orm";
import { londonInstant } from "@/lib/london-time";
import type { connect } from "./client";
import { nextReference } from "./reference-repo";
import { complaints, contactMessages, orders } from "./schema";
import { complaintPictures } from "./upload-repo";

type Db = ReturnType<typeof connect>["db"];

/** Every complaint, newest first (possible spam too — it is kept 30 days), `shown` at a time. */
export async function listComplaints(db: Db, shown: number) {
  const [rows, [{ n }]] = await Promise.all([
    db
      .select({
        reference: complaints.reference,
        name: complaints.name,
        status: complaints.status,
        typed: complaints.orderNumber,
        order: orders.number,
        createdAt: complaints.createdAt,
      })
      .from(complaints)
      .leftJoin(orders, eq(orders.id, complaints.orderId))
      .orderBy(desc(complaints.createdAt), desc(complaints.id))
      .limit(shown),
    db.select({ n: count() }).from(complaints),
  ]);
  return { rows, total: n };
}

export async function complaintCount(db: Db) {
  const [{ n }] = await db.select({ n: count() }).from(complaints);
  return n;
}

/** The complaint page: the complaint, the matched order's number and the pictures. */
export async function complaintDetail(db: Db, reference: string) {
  const [hit] = await db
    .select({ row: complaints, order: orders.number })
    .from(complaints)
    .leftJoin(orders, eq(orders.id, complaints.orderId))
    .where(eq(complaints.reference, reference));
  if (!hit) return null;
  const pictures = await complaintPictures(db, hit.row.id);
  return {
    row: hit.row,
    order: hit.order,
    pictures: pictures.map((p) => ({ id: p.id, name: p.name })),
  };
}

export type ComplaintRow = typeof complaints.$inferSelect;

/** A stored website message (§7.4: kept 30 days). */
export async function contactMessage(db: Db, id: number) {
  const [row] = await db
    .select()
    .from(contactMessages)
    .where(eq(contactMessages.id, id));
  return row ?? null;
}

const SAMPLES = [
  {
    name: "Douglas Kerr",
    email: "douglas@example.co.uk",
    typed: null,
    body: "The sponge was dry at the edges and the buttercream had split by the afternoon.",
    wanted: "Partial refund",
    at: londonInstant("2026-09-02", 10, 15),
  },
  {
    name: "Mairi Sinclair",
    email: "mairi@example.co.uk",
    typed: "BBL-2026-0147",
    body: "The cake arrived at 11:55, right at the end of the window, and the top tier had slipped a little.",
    wanted: "Repair",
    at: londonInstant("2026-09-14", 18, 42),
  },
];

/** The two complaints drawn on 1801:13318, added once (seed and previews). */
export async function ensureSampleComplaints(db: Db) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(complaints)
    .where(like(complaints.formKey, "sample-%"));
  if (n) return 0;
  for (const [i, c] of SAMPLES.entries()) {
    const [order] = c.typed
      ? await db
          .select({ id: orders.id })
          .from(orders)
          .where(eq(orders.number, c.typed))
      : [];
    await db.insert(complaints).values({
      reference: await nextReference(db, "C", 2026),
      formKey: `sample-${i + 1}`,
      orderNumber: c.typed,
      orderId: order?.id ?? null,
      name: c.name,
      email: c.email,
      body: c.body,
      wanted: c.wanted,
      createdAt: c.at,
    });
  }
  return SAMPLES.length;
}
