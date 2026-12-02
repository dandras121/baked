import { inArray, like } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, londonDate } from "@/lib/london-time";
import type { Outgoing, Transport } from "@/lib/mail/transport";
import { INITIAL_SETTINGS } from "@/lib/settings";
import { connect } from "./client";
import { readLog, sendAgain } from "./email-log-repo";
import { mailSends, orders } from "./schema";
import { ensureSettings } from "./settings-repo";

const url = process.env.TEST_DATABASE_URL;
const origin = "https://bakedbylinda.co.uk";
const TO = "mairi@logtest.example";

describe.skipIf(!url)(
  "database: Emails · the send log and Send again (§9.16)",
  () => {
    const conn = url ? connect(url) : null;
    const db = () => conn!.db;
    const sent: Outgoing[] = [];
    const outbox: Transport = {
      name: "outbox",
      async send(m) {
        sent.push(m);
        return { ok: true, id: "x" };
      },
    };
    const now = new Date();
    const today = londonDate(now);
    let seq = 0;
    const made: number[] = [];

    async function order(over: Partial<typeof orders.$inferInsert> = {}) {
      seq++;
      const [o] = await db()
        .insert(orders)
        .values({
          number: `BBL-2026-8${String(seq).padStart(3, "0")}`,
          token: `log${seq}-${Math.random().toString(36).slice(2)}-padding`,
          date: addDays(today, 10),
          earliestDate: addDays(today, 10),
          handover: "delivery",
          deliveryWindow: "morning",
          postcode: "EH49 6HH",
          customerName: "Mairi Sinclair",
          email: TO,
          phone: "07700 900 000",
          consents: {},
          totalPence: 28000,
          amountReceivedPence: 28000,
          paymentIntentId: `pi_log_${seq}_${Math.random().toString(36).slice(2, 8)}`,
          snapshot: {},
          confirmedAt: now,
          ...over,
        })
        .returning();
      made.push(o.id);
      return o;
    }

    async function send(
      key: string,
      template: string,
      over: Partial<typeof mailSends.$inferInsert> = {},
    ) {
      const [s] = await db()
        .insert(mailSends)
        .values({
          key,
          template,
          data: { sample: true },
          to: TO,
          status: "sent",
          deadline: new Date(now.getTime() + 86_400_000),
          createdAt: now,
          sentAt: now,
          ...over,
        })
        .returning();
      return s;
    }

    const clean = () =>
      db().delete(mailSends).where(like(mailSends.to, "%logtest.example"));

    beforeAll(async () => {
      await migrate(db(), { migrationsFolder: "drizzle" });
      await ensureSettings(db(), INITIAL_SETTINGS);
    });
    beforeEach(async () => {
      sent.length = 0;
      await clean();
    });
    afterAll(async () => {
      await clean();
      if (made.length)
        await db().delete(orders).where(inArray(orders.id, made));
      await conn?.close();
    });

    it("the last 30 days, newest first, without sign-in codes, tests or samples", async () => {
      const o = await order();
      const old = await send(`order:${o.id}:1:${o.id}`, "order-confirmed", {
        createdAt: new Date(now.getTime() - 31 * 86_400_000),
      });
      const first = await send(`order:${o.id}:2:${o.date}`, "two-days-before", {
        createdAt: new Date(now.getTime() - 60_000),
      });
      const alert = await send(`alert:new-order:${o.id}`, "alert", {
        data: { kind: "new-order", sample: true },
        to: "info@logtest.example",
      });
      const hidden = await Promise.all([
        send(`test:1:${now.getTime()}`, "order-confirmed"),
        send(`sign-in:${o.id}x`, "alert", { data: { kind: "sign-in-code" } }),
        send(`dev-sample:x:${now.getTime()}`, "order-confirmed"),
      ]);
      const log = await readLog(db(), now);
      const ids = log.map((r) => r.id);
      expect(ids).not.toContain(old.id);
      for (const h of hidden) expect(ids).not.toContain(h.id);
      expect(ids.indexOf(alert.id)).toBeLessThan(ids.indexOf(first.id));
      const row = log.find((r) => r.id === first.id)!;
      expect(row).toMatchObject({
        who: "Mairi Sinclair",
        email: "Two days before",
        result: "Sent",
        canAgain: true,
      });
      expect(log.find((r) => r.id === alert.id)).toMatchObject({
        who: "info@logtest.example",
        email: "New order",
        canAgain: false,
      });
    });

    it("Send again: the same e-mail again under its own key; a double tap sends once", async () => {
      const o = await order();
      const first = await send(`order:${o.id}:2:${o.date}`, "two-days-before");
      expect(await sendAgain(db(), outbox, origin, first.id, now)).toBe("sent");
      expect(await sendAgain(db(), outbox, origin, first.id, now)).toBe("sent");
      expect(sent.filter((m) => m.to === TO)).toHaveLength(1);
      const log = await readLog(db(), now);
      expect(log[0]).toMatchObject({
        who: "Mairi Sinclair",
        email: "Two days before (sent again)",
        result: "Sent",
      });
    });

    it("not on a cancelled order, except 8; not for 2 after D-2", async () => {
      const cancelled = await order({ status: "cancelled" });
      const two = await send(
        `order:${cancelled.id}:2:${cancelled.date}`,
        "two-days-before",
      );
      const eight = await send(`order:${cancelled.id}:8`, "cancelled");
      const late = await order({
        date: addDays(today, 1),
        earliestDate: addDays(today, 1),
      });
      const lateTwo = await send(
        `order:${late.id}:2:${late.date}`,
        "two-days-before",
      );
      const log = await readLog(db(), now);
      const can = (id: number) => log.find((r) => r.id === id)!.canAgain;
      expect(can(two.id)).toBe(false);
      expect(can(eight.id)).toBe(true);
      expect(can(lateTwo.id)).toBe(false);
      expect(await sendAgain(db(), outbox, origin, two.id, now)).toBe("gone");
      expect(await sendAgain(db(), outbox, origin, lateTwo.id, now)).toBe(
        "gone",
      );
      expect(sent).toHaveLength(0);
    });
  },
);
