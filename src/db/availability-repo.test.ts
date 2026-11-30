import { eq, inArray, like } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDay } from "@/lib/admin/availability";
import {
  closeDay,
  closeDays,
  dayOrders,
  openDay,
  openRange,
  readAvailability,
  saveCapacity,
} from "./availability-repo";
import { readCakePage } from "./cake-page-repo";
import { ensureSampleCatalogue } from "./cake-repo";
import { connect } from "./client";
import { addLine } from "./draft-repo";
import { takeHold } from "./hold-repo";
import { closedDays, drafts, orderLines, orders, settings } from "./schema";
import { readSettings } from "./settings-repo";
import { ensureSettings } from "./settings-repo";
import { INITIAL_SETTINGS } from "@/lib/settings";

const url = process.env.TEST_DATABASE_URL;
process.env.BBL_HOLD_MINUTES = "20";

describe.skipIf(!url)("database: Availability (§9.11)", () => {
  const conn = url ? connect(url) : null;
  const db = () => conn!.db;
  // Monday 2 November 2026, noon in London. Days far ahead, so other tests' days never meet these.
  const now = new Date("2026-11-02T12:00:00Z");
  const booked = "2027-04-21";
  const held = "2027-04-22";
  const shut = ["2027-04-23", "2027-04-24", "2027-04-25"];
  const range = ["2027-05-10", "2027-05-11", "2027-05-12", "2027-05-13"];
  let seq = 0;
  const draftIds: string[] = [];

  async function order(
    status: string,
    cakes: string[],
    name = "Mairi Sinclair",
  ) {
    seq++;
    const [o] = await db()
      .insert(orders)
      .values({
        number: `BBL-2027-8${String(seq).padStart(3, "0")}`,
        token: `avl${seq}-${Math.random().toString(36).slice(2)}-padding`,
        status,
        date: booked,
        earliestDate: booked,
        handover: "collection",
        customerName: name,
        email: "mairi@example.co.uk",
        phone: "07700 900 000",
        consents: {},
        totalPence: 28000,
        amountReceivedPence: 28000,
        paymentIntentId: `pi_avl_${seq}_${Math.random().toString(36).slice(2, 8)}`,
        snapshot: {},
        confirmedAt: new Date("2026-10-31T10:00:00Z"),
      })
      .returning();
    await db()
      .insert(orderLines)
      .values(
        cakes.map((c, i) => ({
          orderId: o.id,
          position: i + 1,
          slug: "the-lothian",
          name: c,
          sizeLine: "Two tiers · serves 24",
          pricePence: 28000,
          allergenText: "Contains eggs.",
          allergenKeys: [],
        })),
      );
    return o;
  }

  beforeAll(async () => {
    await migrate(db(), { migrationsFolder: "drizzle" });
    await ensureSettings(db(), INITIAL_SETTINGS);
    await ensureSampleCatalogue(db());
    await db().delete(orders).where(like(orders.number, "BBL-2027-8%"));
    await db()
      .delete(closedDays)
      .where(inArray(closedDays.day, [...shut, ...range]));
  });
  afterAll(async () => {
    await db().delete(orders).where(like(orders.number, "BBL-2027-8%"));
    await db()
      .delete(closedDays)
      .where(inArray(closedDays.day, [...shut, ...range]));
    if (draftIds.length)
      await db().delete(drafts).where(inArray(drafts.id, draftIds));
    await conn?.close();
  });

  it("counts orders and customers' holds apart; a cancelled order frees its day", async () => {
    await order("confirmed", ["The Lothian"]);
    await order("cancelled", ["Bramble & Cream"]);
    const c = (await readCakePage(db(), "the-lothian"))!;
    const a = await addLine(
      db(),
      undefined,
      {
        cakeId: c.id,
        sizeId: c.sizes[0].id,
        answers: { picks: {}, texts: {} },
        inscription: "",
      },
      now,
    );
    draftIds.push(a.draftId);
    expect((await takeHold(db(), a.draftId, held, "a", now)).kind).toBe("held");
    const av = await readAvailability(db(), now);
    expect(av.today).toBe("2026-11-02");
    expect(av.booked.get(booked)).toBe(1);
    expect(av.held.get(held)).toBe(1);
    expect(av.held.get(booked)).toBeUndefined();
    const day = adminDay(held, { ...av, dailyCap: 2, weeklyCap: 9 });
    expect([day.label, day.heldLabel]).toEqual(["free", "+1 held"]);
  });

  it("Tapping a day lists its orders, with their cakes", async () => {
    await order("completed", ["Sugar Peony", "Wee Beastie"], "Ewan Ross");
    const list = await dayOrders(db(), booked);
    expect(list.map((o) => [o.name, o.cakes])).toEqual([
      ["Mairi Sinclair", ["The Lothian"]],
      ["Ewan Ross", ["Sugar Peony", "Wee Beastie"]],
    ]);
  });

  it("Close this day keeps its orders; a range is stored a day at a time, so Open this day opens that day only", async () => {
    for (const d of shut) await closeDay(db(), d, "holiday");
    await closeDay(db(), booked);
    await openDay(db(), shut[1]);
    const av = await readAvailability(db(), now);
    expect([...shut, booked].map((d) => av.closed.has(d))).toEqual([
      true,
      false,
      true,
      true,
    ]);
    expect(av.notes[shut[0]]).toBe("holiday");
    expect((await dayOrders(db(), booked)).length).toBe(2);
    await openDay(db(), booked);
    expect(
      await db().select().from(closedDays).where(eq(closedDays.day, booked)),
    ).toEqual([]);
  });

  it("Close a range stores each day with the note (a day already closed keeps its own); Open the range opens them all", async () => {
    await closeDay(db(), range[1], "dentist");
    await closeDays(db(), range, "holiday");
    let av = await readAvailability(db(), now);
    expect(range.map((d) => av.notes[d])).toEqual([
      "holiday",
      "dentist",
      "holiday",
      "holiday",
    ]);
    await openRange(db(), range[0], range[3]);
    av = await readAvailability(db(), now);
    expect(range.some((d) => av.closed.has(d))).toBe(false);
  });

  it("Change saves the caps and lead times; the other Settings stay", async () => {
    const before = await readSettings(db());
    try {
      await saveCapacity(db(), { dailyCap: 3, weeklyCap: 12 });
      await saveCapacity(db(), { leadTimeDays: 7, bespokeLeadTimeWeeks: 4 });
      const after = await readSettings(db());
      expect(after).toEqual({
        ...before,
        dailyCap: 3,
        weeklyCap: 12,
        leadTimeDays: 7,
        bespokeLeadTimeWeeks: 4,
      });
    } finally {
      await db().update(settings).set({
        dailyCap: before.dailyCap,
        weeklyCap: before.weeklyCap,
        leadTimeDays: before.leadTimeDays,
        bespokeLeadTimeWeeks: before.bespokeLeadTimeWeeks,
      });
    }
  });
});
