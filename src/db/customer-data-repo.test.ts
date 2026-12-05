import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq, inArray, like } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileStore } from "@/lib/storage";
import { connect } from "./client";
import { emailHash } from "./consent-repo";
import {
  customerEmail,
  customerZipName,
  exportCustomerData,
} from "./customer-data-repo";
import {
  adminLog,
  complaints,
  consentEvents,
  contactMessages,
  enquiries,
  mailSends,
  orderLines,
  orderMessages,
  orders,
  storedFiles,
  uploads,
} from "./schema";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("database: Export this customer’s data (§9.17)", () => {
  const conn = url ? connect(url) : null;
  const db = () => conn!.db;
  const tag = `x${Date.now()}`;
  const email = `${tag}@example.co.uk`;
  const orderIds: number[] = [];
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
      .delete(consentEvents)
      .where(eq(consentEvents.emailHash, emailHash(email)));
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

  it("puts everything for the address (any case) in the ZIP, and nothing of anyone else; logs it", async () => {
    const order = async (n: number, mail: string, name: string) => {
      const [o] = await db()
        .insert(orders)
        .values({
          number: `BBL-2099-${tag}-${n}`,
          token: `${tag}-${n}-${Math.random().toString(36).slice(2)}`,
          date: "2099-03-01",
          earliestDate: "2099-03-01",
          handover: "delivery",
          deliveryWindow: "morning",
          address: "1 Main Street",
          town: "Winchburgh",
          postcode: "EH52 6QQ",
          customerName: name,
          email: mail,
          phone: "07700 900 000",
          phoneE164: "+447700900000",
          consents: {},
          marketingOptIn: true,
          totalPence: 18500,
          amountReceivedPence: 18500,
          snapshot: {},
          confirmedAt: new Date("2099-01-10T10:00:00Z"),
        })
        .returning();
      orderIds.push(o.id);
      await db().insert(orderLines).values({
        orderId: o.id,
        position: 1,
        slug: "the-lothian",
        name: "The Lothian",
        sizeLine: "Two tiers · serves 24",
        message: "Happy 40th",
        pricePence: 18500,
        allergenText: "Contains: milk, egg, wheat",
        allergenKeys: [],
      });
      return o;
    };
    const mine = await order(1, ` ${email.toUpperCase()} `, "Mairi Sinclair");
    const theirs = await order(2, `other-${email}`, "Someone Else");
    await db()
      .insert(orderMessages)
      .values({ orderId: mine.id, body: "Can it be lilac?" });
    const [enq] = await db()
      .insert(enquiries)
      .values({
        reference: `BBL-2099-E-${tag}`,
        token: `${tag}-e`,
        formKey: `${tag}-e`,
        answers: { occasion: "Wedding" },
        name: "Mairi Sinclair",
        email,
      })
      .returning();
    const [cmp] = await db()
      .insert(complaints)
      .values({
        reference: `BBL-2099-C-${tag}`,
        formKey: `${tag}-c`,
        orderId: mine.id,
        orderNumber: mine.number,
        name: "Mairi Sinclair",
        email,
        body: "The top tier slipped.",
        wanted: "Repair",
      })
      .returning();
    await db()
      .insert(contactMessages)
      .values({
        formKey: `${tag}-m`,
        name: "Mairi",
        email,
        message: "Hello",
        page: "/contact",
      });
    await db()
      .insert(consentEvents)
      .values({
        emailHash: emailHash(email),
        list: "yearly",
        kind: "out",
        reason: "unsubscribe",
        wording: "Stop these emails",
      });
    await db()
      .insert(mailSends)
      .values({
        key: `${tag}-1`,
        template: "order-confirmed",
        data: {},
        to: email,
        subject: "Your cake is booked",
        deadline: new Date(),
      });
    const store = fileStore(db());
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
    for (const [k, link] of [
      ["e", { enquiryId: enq.id, purpose: "enquiry" }],
      ["c", { complaintId: cmp.id, purpose: "complaint" }],
      ["o", { orderId: theirs.id, purpose: "order" }],
    ] as const) {
      const key = `test/${tag}-${k}.jpg`;
      await store.put(key, jpeg, "image/jpeg");
      await db()
        .insert(uploads)
        .values({
          ...link,
          formKey: crypto.randomUUID(),
          name: "cake.heic",
          fileKey: key,
          thumbKey: key,
          bytes: 4,
          width: 1,
          height: 1,
        });
    }

    expect(await customerEmail(db(), { enquiry: enq.reference })).toBe(email);
    expect(await customerEmail(db(), { order: "BBL-0000-NONE" })).toBeNull();
    const out = await exportCustomerData(
      db(),
      { complaint: cmp.reference },
      { name: "Linda" },
      new Date("2099-03-02T12:00:00Z"),
    );
    const dir = mkdtempSync(join(tmpdir(), "cust-"));
    writeFileSync(join(dir, "c.zip"), out!);
    const list = execFileSync("unzip", ["-Z1", join(dir, "c.zip")], {
      encoding: "utf8",
    });
    expect(list.trim().split("\n")).toEqual([
      "customer.json",
      "orders.csv",
      `pictures/${enq.reference}/cake.jpg`,
      `pictures/${cmp.reference}/cake.jpg`,
    ]);
    execFileSync("unzip", ["-q", join(dir, "c.zip"), "-d", join(dir, "o")]);
    const json = JSON.parse(
      readFileSync(join(dir, "o", "customer.json"), "utf8"),
    );
    expect(json.orders.map((o: { number: string }) => o.number)).toEqual([
      mine.number,
    ]);
    expect(json.orders[0]).toMatchObject({
      name: "Mairi Sinclair",
      cakes: [{ inscription: "Happy 40th", pricePence: 18500 }],
      messages: [{ text: "Can it be lilac?" }],
    });
    expect(json.enquiries[0]).toMatchObject({
      reference: enq.reference,
      pictures: [`pictures/${enq.reference}/cake.jpg`],
    });
    expect(json.complaints[0]).toMatchObject({
      whatsWrong: "The top tier slipped.",
      whatWouldHelp: "Repair",
    });
    expect(json.websiteMessages).toHaveLength(1);
    expect(json.consents.atOrders[0]).toMatchObject({ yearlyEmail: true });
    expect(json.consents.changes[0]).toMatchObject({ kind: "out" });
    expect(json.emails[0]).toMatchObject({ subject: "Your cake is booked" });
    const csv = readFileSync(join(dir, "o", "orders.csv"), "utf8");
    expect(csv).toContain(mine.number);
    expect(csv).not.toContain(theirs.number);

    const log = await db()
      .select()
      .from(adminLog)
      .where(like(adminLog.what, `%${cmp.reference}%`));
    expect(log).toMatchObject([
      {
        byName: "Linda",
        area: "customers",
        what: `Exported the customer data of ${cmp.reference}`,
      },
    ]);
    expect(log[0].what).not.toContain("@");
    expect(customerZipName("2099-03-02")).toBe(
      "bakedbylinda-customer-data-2099-03-02.zip",
    );
  });
});
