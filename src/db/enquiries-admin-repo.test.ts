import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connect } from "./client";
import {
  enquiryDetail,
  ensureSampleEnquiries,
  listEnquiries,
  moveEnquiry,
} from "./enquiries-admin-repo";
import { enquiries, orders, referenceCounters } from "./schema";

const url = process.env.TEST_DATABASE_URL;
const now = new Date("2026-12-03T12:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);

describe.skipIf(!url)("database: the Enquiries list (§9.10)", () => {
  const conn = url ? connect(url) : null;
  const db = () => conn!.db;
  let n = 0;
  const add = (status: string, hours: number, name?: string) => {
    n += 1;
    return db()
      .insert(enquiries)
      .values({
        reference: `BBL-2026-E-${String(9000 + n).padStart(4, "0")}`,
        token: `t-${n}`,
        formKey: `k-${n}`,
        status,
        answers: { occasion: "Birthday" },
        name: name ?? `P${n}`,
        createdAt: hoursAgo(hours),
      });
  };
  beforeAll(async () => {
    await migrate(db(), { migrationsFolder: "drizzle" });
  });
  beforeEach(async () => {
    await db().delete(enquiries);
    await db().delete(referenceCounters);
  });
  afterAll(async () => {
    await db().delete(enquiries);
    await db().delete(referenceCounters);
    await conn?.close();
  });

  it("puts New and Replied on top, newest first, then Ordered and Closed; All leaves spam out", async () => {
    await add("closed", 1, "Closed recently");
    await add("new", 30, "New old");
    await add("replied", 5, "Replied");
    await add("spam", 2, "Spammy");
    await add("ordered", 3, "Ordered");
    await add("new", 4, "New fresh");
    const list = await listEnquiries(db(), { filter: "all", shown: 20 });
    expect(list.rows.map((r) => r.name)).toEqual([
      "New fresh",
      "Replied",
      "New old",
      "Closed recently",
      "Ordered",
    ]);
    expect(list.total).toBe(5);
    expect(list.spam).toBe(1);
    // Waiting = New; the oldest of them.
    expect(list.waiting).toBe(2);
    expect(list.oldest?.getTime()).toBe(hoursAgo(30).getTime());
  });

  it("filters by status, Possible spam included, and counts the whole filter while showing `shown`", async () => {
    for (let i = 0; i < 23; i++) await add("new", i + 1);
    await add("spam", 1, "Spammy");
    const page = await listEnquiries(db(), { filter: "new", shown: 20 });
    expect(page.rows).toHaveLength(20);
    expect(page.total).toBe(23);
    const spam = await listEnquiries(db(), { filter: "spam", shown: 20 });
    expect(spam.rows.map((r) => r.name)).toEqual(["Spammy"]);
    const none = await listEnquiries(db(), { filter: "closed", shown: 20 });
    expect(none).toMatchObject({ rows: [], total: 0 });
  });

  it("says nothing waiting when there is no New enquiry", async () => {
    await add("replied", 2);
    const list = await listEnquiries(db(), { filter: "all", shown: 20 });
    expect(list).toMatchObject({ waiting: 0, oldest: null });
  });

  it("adds the four drawn sample enquiries once", async () => {
    expect(await ensureSampleEnquiries(db(), now)).toBe(4);
    expect(await ensureSampleEnquiries(db(), now)).toBe(0);
    const list = await listEnquiries(db(), { filter: "all", shown: 20 });
    expect(list.rows.map((r) => [r.name, r.status])).toEqual([
      ["Mairi Sinclair", "new"],
      ["Gordon Bell", "new"],
      ["Priya Shah", "replied"],
      ["Neil Ross", "closed"],
    ]);
    expect(list.rows[0].answers).toMatchObject({
      occasion: "Wedding",
      date: "2027-06-20",
    });
  });

  const reload = async (ref: string) => (await enquiryDetail(db(), ref))!.row;

  it("Reply by email moves New to Replied, once; a second press changes nothing", async () => {
    await add("new", 2, "Mairi");
    const ref = `BBL-2026-E-${9000 + n}`;
    const a = await reload(ref);
    const done = await moveEnquiry(
      db(),
      a.id,
      a.version,
      "replied",
      "member:Linda",
      now,
    );
    expect(done).toMatchObject({
      ok: true,
      row: { status: "replied", version: 2, changedBy: "member:Linda" },
    });
    const again = await moveEnquiry(
      db(),
      a.id,
      2,
      "replied",
      "member:Linda",
      now,
    );
    expect(again).toMatchObject({
      ok: false,
      line: null,
      row: { status: "replied" },
    });
  });

  it("Close keeps the status to go back to; Reopen returns to it", async () => {
    await add("replied", 2, "Priya");
    const a = await reload(`BBL-2026-E-${9000 + n}`);
    const closed = await moveEnquiry(
      db(),
      a.id,
      a.version,
      "close",
      "member:Linda",
      now,
    );
    expect(closed).toMatchObject({
      ok: true,
      row: { status: "closed", statusBeforeClose: "replied" },
    });
    const back = await moveEnquiry(
      db(),
      a.id,
      a.version + 1,
      "reopen",
      "member:Linda",
      now,
    );
    expect(back).toMatchObject({
      ok: true,
      row: { status: "replied", statusBeforeClose: null },
    });
  });

  it("an out-of-date version is refused with who changed it and when", async () => {
    await add("new", 2, "Gordon");
    const a = await reload(`BBL-2026-E-${9000 + n}`);
    await moveEnquiry(db(), a.id, a.version, "close", "member:Fiona", now);
    const late = await moveEnquiry(
      db(),
      a.id,
      a.version,
      "replied",
      "member:Linda",
      now,
    );
    expect(late.ok).toBe(false);
    expect(!late.ok && late.line).toMatch(
      /^Fiona changed this at \d{1,2}:\d{2}/,
    );
    expect((await reload(a.reference)).status).toBe("closed");
  });

  it("Not spam moves possible spam to New; nothing else does", async () => {
    await add("spam", 2, "Spammy");
    const a = await reload(`BBL-2026-E-${9000 + n}`);
    expect(
      await moveEnquiry(db(), a.id, a.version, "close", "member:Linda", now),
    ).toMatchObject({ ok: false, line: null });
    expect(
      await moveEnquiry(db(), a.id, a.version, "not-spam", "member:Linda", now),
    ).toMatchObject({ ok: true, row: { status: "new" } });
  });

  it("the detail finds orders sent from the same e-mail, any case", async () => {
    await add("new", 2, "Mairi");
    const ref = `BBL-2026-E-${9000 + n}`;
    await db()
      .update(enquiries)
      .set({ email: "Mairi@Example.co.uk" })
      .where(eq(enquiries.reference, ref));
    const [o] = await db()
      .select({ number: orders.number, email: orders.email })
      .from(orders)
      .limit(1);
    if (o) {
      // Another test's order, lent for a moment and given its address back.
      await db()
        .update(orders)
        .set({ email: "mairi@example.co.uk" })
        .where(eq(orders.number, o.number));
      try {
        expect((await enquiryDetail(db(), ref))!.orderedBefore).toContain(
          o.number,
        );
      } finally {
        await db()
          .update(orders)
          .set({ email: o.email })
          .where(eq(orders.number, o.number));
      }
    }
    expect(await enquiryDetail(db(), "BBL-2026-E-0000")).toBeNull();
  });
});
