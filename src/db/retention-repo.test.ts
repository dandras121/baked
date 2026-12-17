import { eq, inArray, like } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALLERGY_CLEARED, allergyShown } from "@/lib/retention";
import { connect } from "./client";
import {
  clearAllergyNotes,
  deleteAbandonedDrafts,
  deleteExpiredInvites,
  deleteOldComplaints,
  deleteOldEnquiries,
  deleteOldOrders,
  pruneSendLog,
  purgeSpentRecords,
} from "./retention-repo";
import {
  complaints,
  deliveryAttempts,
  drafts,
  enquiries,
  linkChecks,
  mailSends,
  orderHistory,
  orderLines,
  orders,
  storedFiles,
  teamMembers,
  uploads,
} from "./schema";

const url = process.env.TEST_DATABASE_URL;
// 03:00 in London on Tuesday 8 December 2026.
const now = new Date("2026-12-08T03:00:00Z");
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);

describe.skipIf(!url)("database: the retention jobs (§10.10, §12)", () => {
  const conn = url ? connect(url) : null;
  const db = () => conn!.db;
  const tag = `ret${Date.now().toString(36)}`;
  let seq = 0;

  async function order(date: string, o: { note?: string | null } = {}) {
    seq++;
    const [r] = await db()
      .insert(orders)
      .values({
        number: `BBL-${tag}-${seq}`,
        token: `${tag}-${seq}`,
        date,
        earliestDate: date,
        handover: "delivery",
        deliveryWindow: "morning",
        address: "48 Preston Road",
        customerName: `Customer ${seq}`,
        email: `${tag}${seq}@example.com`,
        allergyNote: o.note === undefined ? "No nuts please" : o.note,
        kind: "catalogue",
        status: "completed",
        phone: "07700 900 000",
        consents: { allergy: { at: "2026-01-01", wording: "I agree" } },
        totalPence: 18500,
        amountReceivedPence: 18500,
        snapshot: {},
        confirmedAt: new Date("2020-01-01T10:00:00Z"),
      })
      .returning();
    return r;
  }
  async function enquiry(
    createdAt: Date,
    o: { status?: string; orderId?: number; dietary?: boolean } = {},
  ) {
    seq++;
    const [r] = await db()
      .insert(enquiries)
      .values({
        reference: `BBL-${tag}-E-${seq}`,
        token: `${tag}-e-${seq}`,
        formKey: crypto.randomUUID(),
        status: o.status ?? (o.orderId ? "ordered" : "replied"),
        orderId: o.orderId ?? null,
        answers: o.dietary
          ? {
              occasion: "Birthday",
              dietary: ["No nuts"],
              notes: "My son is allergic",
            }
          : { occasion: "Birthday" },
        name: `Enquirer ${seq}`,
        email: `${tag}e${seq}@example.com`,
        createdAt,
      })
      .returning();
    return r;
  }
  async function complaint(
    createdAt: Date,
    o: { status?: string; orderId?: number } = {},
  ) {
    seq++;
    const [r] = await db()
      .insert(complaints)
      .values({
        reference: `BBL-${tag}-C-${seq}`,
        formKey: crypto.randomUUID(),
        status: o.status ?? "new",
        orderId: o.orderId ?? null,
        name: `Complainer ${seq}`,
        email: `${tag}c${seq}@example.com`,
        body: "The cake arrived late.",
        createdAt,
      })
      .returning();
    return r;
  }
  /** A picture with its two files in the database file store. */
  async function picture(to: {
    enquiryId?: number;
    complaintId?: number;
    orderId?: number;
  }) {
    seq++;
    const file = `${tag}/p${seq}.jpg`;
    const thumb = `${tag}/p${seq}-t.jpg`;
    await db()
      .insert(storedFiles)
      .values(
        [file, thumb].map((key) => ({
          key,
          contentType: "image/jpeg",
          data: Buffer.from("x"),
        })),
      );
    await db()
      .insert(uploads)
      .values({
        purpose: to.orderId ? "order" : to.enquiryId ? "enquiry" : "complaint",
        formKey: crypto.randomUUID(),
        name: "cake.jpg",
        fileKey: file,
        thumbKey: thumb,
        bytes: 1,
        width: 1,
        height: 1,
        attachedAt: now,
        ...to,
      });
    return file;
  }
  const fileKept = async (key: string) =>
    (await db().select().from(storedFiles).where(eq(storedFiles.key, key)))
      .length > 0;
  const row = async (id: number) =>
    (await db().select().from(orders).where(eq(orders.id, id)))[0];

  beforeAll(async () => {
    await migrate(db(), { migrationsFolder: "drizzle" });
  });
  afterAll(async () => {
    await db()
      .delete(orders)
      .where(like(orders.number, `BBL-${tag}-%`));
    await db()
      .delete(enquiries)
      .where(like(enquiries.reference, `BBL-${tag}-%`));
    await db()
      .delete(complaints)
      .where(like(complaints.reference, `BBL-${tag}-%`));
    await db()
      .delete(mailSends)
      .where(like(mailSends.key, `%${tag}%`));
    await db()
      .delete(storedFiles)
      .where(like(storedFiles.key, `${tag}/%`));
    await conn?.close();
  });

  it("allergy notes: cleared 90 days after the last handover date; a redelivery or a recent complaint waits; the consent stays", async () => {
    // 8 December − 90 days = 9 September.
    const due = await order("2026-09-09");
    const notYet = await order("2026-09-10");
    const redelivered = await order("2026-09-01");
    await db()
      .insert(deliveryAttempts)
      .values([
        { orderId: redelivered.id, attempt: 1, day: "2026-09-01" },
        { orderId: redelivered.id, attempt: 2, day: "2026-09-15" },
      ]);
    const complained = await order("2026-08-01");
    await complaint(ago(60), { orderId: complained.id });
    const oldComplaint = await order("2026-08-01");
    await complaint(ago(95), { orderId: oldComplaint.id });
    const noNote = await order("2026-08-01", { note: null });
    const fromEnquiry = await order("2026-08-01", { note: null });
    const enq = await enquiry(ago(200), {
      orderId: fromEnquiry.id,
      dietary: true,
    });
    await db()
      .insert(orderHistory)
      .values([
        {
          orderId: due.id,
          at: ago(100),
          byName: "Linda",
          what: "Edited the order · Allergy note: No nuts → No nuts please",
        },
        {
          orderId: due.id,
          at: ago(100),
          byName: "Linda",
          what: "Marked collected",
        },
      ]);

    expect(await clearAllergyNotes(db(), now)).toBeGreaterThanOrEqual(3);
    const d = await row(due.id);
    expect(d.allergyNote).toBeNull();
    expect(d.allergyClearedAt).toEqual(now);
    expect(allergyShown(d)).toBe(ALLERGY_CLEARED);
    expect(d.consents).toEqual({
      allergy: { at: "2026-01-01", wording: "I agree" },
    });
    expect((await row(notYet.id)).allergyNote).toBe("No nuts please");
    expect((await row(redelivered.id)).allergyNote).toBe("No nuts please");
    expect((await row(complained.id)).allergyNote).toBe("No nuts please");
    expect((await row(oldComplaint.id)).allergyNote).toBeNull();
    // No note, no “Cleared” line.
    expect(allergyShown(await row(noNote.id))).toBeNull();
    // The enquiry it came from loses its dietary answers and the notes for Linda
    // (owner decision 2026-12-17); the order then reads “Cleared”.
    const [e] = await db()
      .select()
      .from(enquiries)
      .where(eq(enquiries.id, enq.id));
    expect(e.answers).toEqual({ occasion: "Birthday" });
    expect(allergyShown(await row(fromEnquiry.id))).toBe(ALLERGY_CLEARED);
    // The history keeps that the order was edited, not the note.
    const history = await db()
      .select({ what: orderHistory.what })
      .from(orderHistory)
      .where(eq(orderHistory.orderId, due.id));
    expect(history.map((h) => h.what).sort()).toEqual([
      "Edited the order",
      "Marked collected",
    ]);
    // A second night changes nothing more for these.
    await clearAllergyNotes(db(), now);
    expect((await row(due.id)).allergyClearedAt).toEqual(now);
  });

  it("enquiries: not ordered after 12 months, possible spam after 30 days, with their pictures; ordered ones stay", async () => {
    const old = await enquiry(new Date("2025-12-07T12:00:00Z"));
    const young = await enquiry(new Date("2025-12-09T12:00:00Z"));
    const spam = await enquiry(ago(31), { status: "spam" });
    const newSpam = await enquiry(ago(29), { status: "spam" });
    const o = await order("2025-01-10");
    const ordered = await enquiry(new Date("2024-12-01T12:00:00Z"), {
      orderId: o.id,
    });
    const pic = await picture({ enquiryId: old.id });
    expect(await deleteOldEnquiries(db(), now)).toBeGreaterThanOrEqual(2);
    const left = (
      await db()
        .select({ id: enquiries.id })
        .from(enquiries)
        .where(
          inArray(enquiries.id, [
            old.id,
            young.id,
            spam.id,
            newSpam.id,
            ordered.id,
          ]),
        )
    ).map((e) => e.id);
    expect(left.sort()).toEqual([young.id, newSpam.id, ordered.id].sort());
    expect(await fileKept(pic)).toBe(false);
  });

  it("complaints: possible spam after 30 days, without an order after 6 years; one about an order stays with it", async () => {
    const spam = await complaint(ago(31), { status: "spam" });
    const lone = await complaint(new Date("2020-12-07T12:00:00Z"));
    const recent = await complaint(new Date("2020-12-09T12:00:00Z"));
    const o = await order("2026-01-10");
    const matched = await complaint(new Date("2020-01-01T12:00:00Z"), {
      orderId: o.id,
    });
    const pic = await picture({ complaintId: lone.id });
    await deleteOldComplaints(db(), now);
    const left = (
      await db()
        .select({ id: complaints.id })
        .from(complaints)
        .where(
          inArray(complaints.id, [spam.id, lone.id, recent.id, matched.id]),
        )
    ).map((c) => c.id);
    expect(left.sort()).toEqual([recent.id, matched.id].sort());
    expect(await fileKept(pic)).toBe(false);
  });

  it("orders: 6 years after their date, with their lines, the enquiry, complaints, draft and pictures", async () => {
    const old = await order("2020-12-07");
    const kept = await order("2020-12-08");
    await db().insert(orderLines).values({
      orderId: old.id,
      position: 1,
      slug: "the-lothian",
      name: "The Lothian",
      sizeLine: "Serves 24",
      pricePence: 18500,
      allergenText: "Contains gluten (wheat), eggs and milk.",
      allergenKeys: [],
    });
    const enq = await enquiry(new Date("2020-11-01T12:00:00Z"), {
      orderId: old.id,
    });
    const cmp = await complaint(new Date("2020-12-10T12:00:00Z"), {
      orderId: old.id,
    });
    const sketch = await picture({ orderId: old.id });
    const cmpPic = await picture({ complaintId: cmp.id });
    expect(await deleteOldOrders(db(), now)).toBeGreaterThanOrEqual(1);
    expect(await row(old.id)).toBeUndefined();
    expect(await row(kept.id)).toBeDefined();
    expect(
      await db()
        .select()
        .from(orderLines)
        .where(eq(orderLines.orderId, old.id)),
    ).toHaveLength(0);
    expect(
      await db().select().from(enquiries).where(eq(enquiries.id, enq.id)),
    ).toHaveLength(0);
    expect(
      await db().select().from(complaints).where(eq(complaints.id, cmp.id)),
    ).toHaveLength(0);
    expect(await fileKept(sketch)).toBe(false);
    expect(await fileKept(cmpPic)).toBe(false);
  });

  it("the send log: after 30 days an entry goes, unless its key belongs to a kept order, enquiry or complaint — then only the key stays", async () => {
    const o = await order("2026-10-01");
    const e = await enquiry(ago(40));
    const mail = (key: string, createdAt: Date) => ({
      key,
      template: "x",
      data: { orderId: 1 },
      to: "someone@example.com",
      subject: "Your cake",
      html: "<p>Hello</p>",
      text: "Hello",
      status: "sent",
      deadline: createdAt,
      createdAt,
    });
    await db()
      .insert(mailSends)
      .values([
        mail(`order:${o.id}:1:${tag}`, ago(31)),
        mail(`enquiry:${e.reference}:6`, ago(31)),
        mail(`order:999999999:1:${tag}`, ago(31)),
        mail(`daily:${tag}:2026-11-01`, ago(31)),
        mail(`daily:${tag}:2026-11-20`, ago(29)),
      ]);
    await pruneSendLog(db(), now);
    const left = await db()
      .select()
      .from(mailSends)
      .where(like(mailSends.key, `%${tag}%`));
    const byKey = new Map(left.map((m) => [m.key, m]));
    expect(byKey.has(`order:999999999:1:${tag}`)).toBe(false);
    expect(byKey.has(`daily:${tag}:2026-11-01`)).toBe(false);
    expect(byKey.get(`daily:${tag}:2026-11-20`)!.to).toBe(
      "someone@example.com",
    );
    for (const key of [`order:${o.id}:1:${tag}`]) {
      const m = byKey.get(key)!;
      expect(m.status).toBe("sent");
      expect([m.to, m.subject, m.html, m.text, m.data]).toEqual([
        "",
        null,
        null,
        null,
        {},
      ]);
    }
    const enquiryMail = (
      await db()
        .select()
        .from(mailSends)
        .where(eq(mailSends.key, `enquiry:${e.reference}:6`))
    )[0];
    expect(enquiryMail.to).toBe("");
  });

  it("abandoned drafts go 30 days after their last activity; status-check counts after a day", async () => {
    const [gone] = await db()
      .insert(drafts)
      .values({ status: "abandoned", lastActivityAt: ago(31) })
      .returning();
    const [young] = await db()
      .insert(drafts)
      .values({ status: "abandoned", lastActivityAt: ago(29) })
      .returning();
    const [live] = await db()
      .insert(drafts)
      .values({ status: "draft", lastActivityAt: ago(40) })
      .returning();
    await deleteAbandonedDrafts(db(), now);
    const left = (
      await db()
        .select({ id: drafts.id })
        .from(drafts)
        .where(inArray(drafts.id, [gone.id, young.id, live.id]))
    ).map((d) => d.id);
    expect(left.sort()).toEqual([young.id, live.id].sort());

    const o = await order("2026-11-01");
    await db()
      .insert(linkChecks)
      .values([
        { orderId: o.id, connection: "c", ok: false, at: ago(2) },
        { orderId: o.id, connection: "c", ok: false, at: ago(0.5) },
      ]);
    await purgeSpentRecords(db(), now);
    expect(
      await db().select().from(linkChecks).where(eq(linkChecks.orderId, o.id)),
    ).toHaveLength(1);
  });

  it("a team invite nobody used goes 30 days after its link ran out; an open one and an active member stay", async () => {
    const rows = await db()
      .insert(teamMembers)
      .values([
        {
          name: "Old",
          email: `${tag}-old@example.com`,
          role: "helper",
          status: "invited",
          inviteExpiresAt: ago(31),
        },
        {
          name: "Recent",
          email: `${tag}-recent@example.com`,
          role: "helper",
          status: "invited",
          inviteExpiresAt: ago(29),
        },
        {
          name: "Open",
          email: `${tag}-open@example.com`,
          role: "helper",
          status: "invited",
          inviteExpiresAt: ago(-5),
        },
        {
          name: "Joined",
          email: `${tag}-joined@example.com`,
          role: "helper",
          status: "active",
          inviteExpiresAt: ago(60),
        },
      ])
      .returning();
    expect(await deleteExpiredInvites(db(), now)).toBeGreaterThanOrEqual(1);
    const left = await db()
      .select({ name: teamMembers.name })
      .from(teamMembers)
      .where(
        inArray(
          teamMembers.id,
          rows.map((r) => r.id),
        ),
      );
    expect(left.map((r) => r.name).sort()).toEqual([
      "Joined",
      "Open",
      "Recent",
    ]);
    await db()
      .delete(teamMembers)
      .where(
        inArray(
          teamMembers.id,
          rows.map((r) => r.id),
        ),
      );
  });
});
