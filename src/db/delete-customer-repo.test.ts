import { eq, inArray, like } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DELETED_CUSTOMER, scrubHistory } from "@/lib/admin/delete-customer";
import { fileStore } from "@/lib/storage";
import { connect } from "./client";
import { emailHash, listState } from "./consent-repo";
import {
  deleteBlocker,
  deleteCustomer,
  deleteEnquiry,
  deleteLine,
} from "./delete-customer-repo";
import {
  adminLog,
  complaints,
  consentEvents,
  contactMessages,
  deliveryAttempts,
  enquiries,
  mailSends,
  orderHistory,
  orderLines,
  orderMessages,
  orders,
  paymentLinks,
  refunds,
  storedFiles,
  uploads,
} from "./schema";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("database: Delete this customer (§9.17)", () => {
  const conn = url ? connect(url) : null;
  const db = () => conn!.db;
  const tag = `d${Date.now()}`;
  const orderIds: number[] = [];
  let seq = 0;
  beforeAll(async () => {
    await migrate(db(), { migrationsFolder: "drizzle" });
  });
  afterAll(async () => {
    await db()
      .delete(enquiries)
      .where(like(enquiries.formKey, `${tag}%`));
    await db()
      .delete(complaints)
      .where(like(complaints.formKey, `${tag}%`));
    await db()
      .delete(contactMessages)
      .where(like(contactMessages.formKey, `${tag}%`));
    await db()
      .delete(mailSends)
      .where(like(mailSends.key, `${tag}%`));
    await db()
      .delete(adminLog)
      .where(like(adminLog.what, `%${tag}%`));
    await db()
      .delete(storedFiles)
      .where(like(storedFiles.key, `test/${tag}%`));
    if (orderIds.length)
      await db().delete(orders).where(inArray(orders.id, orderIds));
    await conn?.close();
  });

  const order = async (
    email: string,
    over: Partial<typeof orders.$inferInsert> = {},
  ) => {
    seq++;
    const [o] = await db()
      .insert(orders)
      .values({
        number: `BBL-2099-${tag}-${seq}`,
        kind: "manual",
        status: "completed",
        token: `${tag}-${seq}-${Math.random().toString(36).slice(2)}`,
        date: "2099-03-01",
        earliestDate: "2099-03-01",
        handover: "delivery",
        deliveryWindow: "morning",
        address: "1 Main Street",
        town: "Winchburgh",
        postcode: "EH52 6QQ",
        customerName: "Mairi Sinclair",
        email,
        phone: "07700 900 000",
        phoneE164: "+447700900000",
        cakeFor: "Mum's 60th",
        allergyNote: "No nuts",
        consents: {},
        marketingOptIn: true,
        totalPence: 10000,
        amountReceivedPence: 10000,
        snapshot: {
          takenAt: "x",
          date: null,
          handover: null,
          window: null,
          lines: [{ name: "The Lothian", message: "Happy 60th, Mum" }],
        },
        confirmedAt: new Date("2099-01-10T10:00:00Z"),
        ...over,
      })
      .returning();
    orderIds.push(o.id);
    await db().insert(orderLines).values({
      orderId: o.id,
      position: 1,
      slug: "the-lothian",
      name: "The Lothian",
      sizeLine: "serves 12",
      message: "Happy 60th, Mum",
      pricePence: o.totalPence,
      allergenText: "Contains eggs.",
      allergenKeys: [],
    });
    return o;
  };

  it("says why it cannot be done yet, in the order the spec lists the reasons", async () => {
    const mail = `${tag}-b@example.com`;
    const live = await order(mail, { status: "confirmed" });
    expect(await deleteBlocker(db(), mail)).toEqual({ kind: "upcoming" });
    await db()
      .update(orders)
      .set({ status: "completed" })
      .where(eq(orders.id, live.id));
    const [r] = await db()
      .insert(refunds)
      .values({
        orderId: live.id,
        kind: "goodwill",
        amountPence: 500,
        paymentIntentId: "pi_test",
        status: "pending",
      })
      .returning();
    expect(await deleteBlocker(db(), mail)).toEqual({ kind: "refund" });
    await db().delete(refunds).where(eq(refunds.id, r.id));
    const cancelled = await order(mail, {
      status: "cancelled",
      cancellation: { handPence: 1500 },
    });
    expect(await deleteBlocker(db(), mail)).toEqual({
      kind: "hand",
      pence: 1500,
    });
    await db()
      .update(orders)
      .set({ cancellation: { handPence: 0 } })
      .where(eq(orders.id, cancelled.id));
    await db()
      .update(orders)
      .set({ amountReceivedPence: 7200 })
      .where(eq(orders.id, live.id));
    expect(await deleteLine(db(), { order: live.number })).toBe(
      `${live.number} still has £28.00 to pay — settle it first.`,
    );
    expect(
      await deleteCustomer(db(), null, { order: live.number }, { name: "L" }),
    ).toEqual({
      kind: "blocked",
      line: `${live.number} still has £28.00 to pay — settle it first.`,
    });
    await db()
      .update(orders)
      .set({ amountReceivedPence: 10000 })
      .where(eq(orders.id, live.id));
    expect(await deleteBlocker(db(), mail)).toBeNull();
  });

  it("keeps the orders as the tax record and removes everything else of that address; no one else is touched", async () => {
    const mail = `${tag}-m@example.com`;
    const mine = await order(` ${mail.toUpperCase()}`);
    const other = await order(`${tag}-other@example.com`);
    await db().insert(orderMessages).values({ orderId: mine.id, body: "Hi" });
    await db()
      .insert(orderHistory)
      .values([
        {
          orderId: mine.id,
          at: new Date(),
          byName: "Linda",
          what: "Edited the order · Name: Mairi → Mairi Sinclair",
        },
        {
          orderId: mine.id,
          at: new Date(),
          byName: "Linda",
          what: "Recorded a payment · Cash £10.00 · 1 Mar",
        },
      ]);
    const [link] = await db()
      .insert(paymentLinks)
      .values({
        orderId: mine.id,
        token: `${tag}-link`,
        purpose: "redelivery",
        amountPence: 1500,
        sentOn: "2099-03-01",
      })
      .returning();
    const [attempt] = await db()
      .insert(deliveryAttempts)
      .values({
        orderId: mine.id,
        attempt: 1,
        day: "2099-03-01",
        outcome: "nobody-in",
        token: `${tag}-attempt-token-xxxxxx`,
      })
      .returning();
    const [enq] = await db()
      .insert(enquiries)
      .values({
        reference: `BBL-2099-E-${tag}`,
        token: `${tag}-e`,
        formKey: `${tag}-e`,
        answers: {},
        name: "Mairi Sinclair",
        email: mail,
      })
      .returning();
    await db()
      .insert(complaints)
      .values({
        reference: `BBL-2099-C-${tag}`,
        formKey: `${tag}-c`,
        name: "Mairi Sinclair",
        email: mail,
        body: "x",
      });
    await db()
      .insert(contactMessages)
      .values({
        formKey: `${tag}-m`,
        name: "Mairi",
        email: mail,
        message: "Hello",
        page: "/contact",
      });
    await db()
      .insert(mailSends)
      .values([
        {
          key: `${tag}-sent`,
          template: "order-confirmed",
          data: { name: "Mairi" },
          to: mail,
          subject: "Mairi, your cake is booked",
          status: "sent",
          deadline: new Date(),
        },
        {
          key: `${tag}-queued`,
          template: "thanks",
          data: { name: "Mairi" },
          to: mail,
          deadline: new Date(),
        },
      ]);
    const key = `test/${tag}-e.jpg`;
    await fileStore(db()).put(key, Buffer.from([1]), "image/jpeg");
    await db().insert(uploads).values({
      purpose: "enquiry",
      formKey: crypto.randomUUID(),
      name: "cake.jpg",
      fileKey: key,
      thumbKey: key,
      bytes: 1,
      width: 1,
      height: 1,
      enquiryId: enq.id,
    });

    const r = await deleteCustomer(
      db(),
      null,
      { enquiry: enq.reference },
      { name: "Linda" },
    );
    expect(r).toEqual({ kind: "deleted" });

    const [o] = await db().select().from(orders).where(eq(orders.id, mine.id));
    expect(o).toMatchObject({
      customerName: DELETED_CUSTOMER,
      email: "",
      phone: "",
      phoneE164: null,
      address: null,
      town: null,
      postcode: null,
      cakeFor: null,
      allergyNote: null,
      number: mine.number,
      totalPence: 10000,
      status: "completed",
    });
    expect(o.token).not.toBe(mine.token);
    expect(JSON.stringify(o.snapshot)).not.toContain("Happy 60th");
    const [line] = await db()
      .select()
      .from(orderLines)
      .where(eq(orderLines.orderId, mine.id));
    expect(line.message).toBe("");
    const history = await db()
      .select({ what: orderHistory.what })
      .from(orderHistory)
      .where(eq(orderHistory.orderId, mine.id))
      .orderBy(orderHistory.id);
    expect(history.map((h) => h.what)).toEqual([
      "Edited the order",
      "Recorded a payment · Cash £10.00 · 1 Mar",
      "Deleted the customer’s data — the order is kept for tax",
    ]);
    expect(
      await db()
        .select()
        .from(orderMessages)
        .where(eq(orderMessages.orderId, mine.id)),
    ).toEqual([]);
    const [l] = await db()
      .select()
      .from(paymentLinks)
      .where(eq(paymentLinks.id, link.id));
    expect(l.status).toBe("withdrawn");
    const [a] = await db()
      .select()
      .from(deliveryAttempts)
      .where(eq(deliveryAttempts.id, attempt.id));
    expect(a.sortedBy).toBe("deleted");
    for (const t of [enquiries, complaints, contactMessages] as const)
      expect(
        await db()
          .select()
          .from(t)
          .where(like(t.formKey, `${tag}-%`)),
      ).toEqual([]);
    expect(
      await db().select().from(uploads).where(eq(uploads.fileKey, key)),
    ).toEqual([]);
    expect(await fileStore(db()).get(key)).toBeNull();
    const sends = await db()
      .select()
      .from(mailSends)
      .where(like(mailSends.key, `${tag}-%`))
      .orderBy(mailSends.key);
    expect(sends).toMatchObject([
      {
        to: DELETED_CUSTOMER,
        status: "failed",
        data: {},
        lastError: "The customer was deleted",
      },
      { to: DELETED_CUSTOMER, status: "sent", subject: null, data: {} },
    ]);
    const hash = emailHash(mail);
    expect(await listState(db(), hash, "yearly")).toBe("deleted");
    expect(await listState(db(), hash, "thanks")).toBe("deleted");
    await db().delete(consentEvents).where(eq(consentEvents.emailHash, hash));
    const [log] = await db()
      .select()
      .from(adminLog)
      .where(like(adminLog.what, `%${enq.reference}%`));
    expect(log).toMatchObject({
      byName: "Linda",
      area: "customers",
      what: `Deleted the customer of ${enq.reference}`,
    });

    const [untouched] = await db()
      .select()
      .from(orders)
      .where(eq(orders.id, other.id));
    expect(untouched).toMatchObject({
      customerName: "Mairi Sinclair",
      token: other.token,
    });
  });

  it("Delete this enquiry removes the enquiry and its pictures", async () => {
    const [e] = await db()
      .insert(enquiries)
      .values({
        reference: `BBL-2099-E-${tag}n`,
        token: `${tag}-n`,
        formKey: `${tag}-n`,
        answers: {},
        name: "Ross",
        phone: "+447700900127",
      })
      .returning();
    expect(await deleteEnquiry(db(), e.reference, { name: "Linda" })).toBe(
      true,
    );
    expect(
      await db().select().from(enquiries).where(eq(enquiries.id, e.id)),
    ).toEqual([]);
    expect(await deleteEnquiry(db(), e.reference, { name: "Linda" })).toBe(
      false,
    );
  });

  it("a HISTORY line keeps only its first part when it carries the customer's details", () => {
    expect(scrubHistory("Changed the order · Address: a → b")).toBe(
      "Changed the order",
    );
    expect(
      scrubHistory("Change waiting for £20.00 — link sent · Serves: 12 → 20"),
    ).toBe("Change waiting for £20.00 — link sent");
    expect(scrubHistory("Cancelled the order · £10.00 back")).toBe(
      "Cancelled the order · £10.00 back",
    );
  });
});
