import { eq, like } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { londonInstant } from "@/lib/london-time";
import { connect } from "./client";
import {
  complaintDetail,
  contactMessage,
  ensureSampleComplaints,
  listComplaints,
} from "./complaints-admin-repo";
import { complaints, contactMessages, uploads } from "./schema";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("database: complaints in the admin (§9.10)", () => {
  const conn = url ? connect(url) : null;
  const db = () => conn!.db;
  const tag = `T${Date.now()}`;
  beforeAll(async () => {
    await migrate(db(), { migrationsFolder: "drizzle" });
  });
  afterAll(async () => {
    await db()
      .delete(complaints)
      .where(like(complaints.formKey, `${tag}-%`));
    await db()
      .delete(contactMessages)
      .where(like(contactMessages.formKey, `${tag}-%`));
    await conn?.close();
  });

  it("lists every complaint newest first (possible spam too), with the total; the detail has the pictures", async () => {
    const far = (d: string) => londonInstant(d, 12);
    const [older, newer] = await db()
      .insert(complaints)
      .values([
        {
          reference: `BBL-2099-C-${tag}1`,
          formKey: `${tag}-1`,
          name: "Older",
          email: "a@example.com",
          body: "x",
          createdAt: far("2099-01-01"),
        },
        {
          reference: `BBL-2099-C-${tag}2`,
          formKey: `${tag}-2`,
          status: "spam",
          orderNumber: "BBL-2099-0001",
          name: "Newer",
          email: "b@example.com",
          body: "y",
          createdAt: far("2099-01-02"),
        },
      ])
      .returning();
    await db()
      .insert(uploads)
      .values({
        purpose: "complaint",
        formKey: crypto.randomUUID(),
        name: "cake.jpg",
        fileKey: `k-${tag}`,
        thumbKey: `t-${tag}`,
        bytes: 1,
        width: 1,
        height: 1,
        complaintId: newer.id,
      });
    const list = await listComplaints(db(), 2);
    expect(list.rows.map((r) => r.reference)).toEqual([
      newer.reference,
      older.reference,
    ]);
    expect(list.rows[0]).toMatchObject({
      status: "spam",
      typed: "BBL-2099-0001",
      order: null,
    });
    expect(list.total).toBeGreaterThanOrEqual(2);
    const d = (await complaintDetail(db(), newer.reference))!;
    expect(d.order).toBeNull();
    expect(d.pictures.map((p) => p.name)).toEqual(["cake.jpg"]);
    expect(await complaintDetail(db(), "BBL-2099-C-none")).toBeNull();
    await db().delete(uploads).where(eq(uploads.complaintId, newer.id));
  });

  it("the drawn samples are added once", async () => {
    await ensureSampleComplaints(db());
    expect(await ensureSampleComplaints(db())).toBe(0);
    const rows = await db()
      .select()
      .from(complaints)
      .where(like(complaints.formKey, "sample-%"));
    expect(rows.map((r) => r.name).sort()).toEqual([
      "Douglas Kerr",
      "Mairi Sinclair",
    ]);
  });

  it("reads a stored website message", async () => {
    const [m] = await db()
      .insert(contactMessages)
      .values({
        formKey: `${tag}-m`,
        name: "Shona",
        email: "s@example.com",
        message: "Hello",
        page: "/contact",
      })
      .returning();
    expect(await contactMessage(db(), m.id)).toMatchObject({
      name: "Shona",
      message: "Hello",
    });
    expect(await contactMessage(db(), 0)).toBeNull();
  });
});
