import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { readCakePage } from "./cake-page-repo";
import { ensureSampleCatalogue } from "./cake-repo";
import { connect } from "./client";
import {
  declinePaused,
  DECLINE_LIMIT,
  purgeDeclines,
  recordDecline,
} from "./decline-repo";
import { addLine } from "./draft-repo";
import { takeHold } from "./hold-repo";
import { ensurePaymentIntent, preparePayment } from "./payment-repo";
import { drafts, payDeclines, settings } from "./schema";
import { countingGateway } from "./test-gateway";

const url = process.env.TEST_DATABASE_URL;
process.env.BBL_HOLD_MINUTES = "20";

describe.skipIf(!url)(
  "database: the pause after declined payments (§10.9 Pay)",
  () => {
    const conn = url ? connect(url) : null;
    const db = () => conn!.db;
    let line: Parameters<typeof addLine>[2];
    const now = new Date("2026-11-02T12:00:00Z");
    const later = (min: number) => new Date(now.getTime() + min * 60 * 1000);
    const day = "2026-11-20";
    let seq = 0;

    /** A draft with a held day and its PaymentIntent; Pay pressed once from `connection`. */
    async function paying(connection: string) {
      const { draftId } = await addLine(db(), undefined, line, now);
      await takeHold(db(), draftId, day, connection, now);
      const { gw } = countingGateway();
      const intent = await ensurePaymentIntent(db(), draftId, gw);
      await db()
        .update(drafts)
        .set({ payConnection: connection })
        .where(eq(drafts.id, draftId));
      return { draftId, intent, gw };
    }
    const decline = (pi: string, at = now) =>
      recordDecline(db(), `evt_${++seq}`, pi, at);

    beforeAll(async () => {
      await migrate(db(), { migrationsFolder: "drizzle" });
      await ensureSampleCatalogue(db());
      const c = (await readCakePage(db(), "the-lothian"))!;
      line = {
        cakeId: c.id,
        sizeId: c.sizes[0].id,
        answers: { picks: {}, texts: {} },
        inscription: "",
      };
    });
    beforeEach(async () => {
      await db().delete(payDeclines);
      await db().delete(drafts);
      await db().update(settings).set({
        dailyCap: 50,
        weeklyCap: 200,
        leadTimeDays: 5,
        deliveryChargePence: 0,
      });
    });
    afterAll(async () => conn?.close());

    it("5 declines of one order in an hour pause it; 4 do not; an hour after the 5th it opens again", async () => {
      const { draftId, intent } = await paying("conn-a");
      for (let i = 0; i < DECLINE_LIMIT.perDraft - 1; i++)
        await decline(intent.id, later(i));
      expect(await declinePaused(db(), draftId, "conn-b", later(5))).toBe(
        false,
      );
      await decline(intent.id, later(4));
      expect(await declinePaused(db(), draftId, "conn-b", later(5))).toBe(true);
      // The first decline leaves the hour at minute 60: 4 are left, so it opens again.
      expect(await declinePaused(db(), draftId, "conn-b", later(60.5))).toBe(
        false,
      );
    });

    it("a redelivered event counts once; an event for an unknown PaymentIntent counts nothing", async () => {
      const { draftId, intent } = await paying("conn-a");
      expect(await recordDecline(db(), "evt_same", intent.id, now)).toBe(true);
      expect(await recordDecline(db(), "evt_same", intent.id, now)).toBe(false);
      expect(await recordDecline(db(), "evt_other", "pi_unknown", now)).toBe(
        false,
      );
      const rows = await db()
        .select()
        .from(payDeclines)
        .where(eq(payDeclines.draftId, draftId));
      expect(rows).toHaveLength(1);
      expect(rows[0].connection).toBe("conn-a");
    });

    it("10 declines from one connection across orders pause every order from it, not another connection's", async () => {
      const first = await paying("conn-a");
      for (let i = 0; i < 4; i++) await decline(first.intent.id, later(i));
      const second = await paying("conn-a");
      for (let i = 0; i < 4; i++) await decline(second.intent.id, later(i));
      const third = await paying("conn-a");
      await decline(third.intent.id, later(8));
      const fresh = await paying("conn-a");
      expect(
        await declinePaused(db(), fresh.draftId, "conn-a", later(10)),
      ).toBe(false);
      await decline(third.intent.id, later(9));
      // 10 from conn-a: a new order from it is paused, the same order from another connection is not.
      expect(
        await declinePaused(db(), fresh.draftId, "conn-a", later(10)),
      ).toBe(true);
      expect(
        await declinePaused(db(), fresh.draftId, "conn-b", later(10)),
      ).toBe(false);
    });

    it("Pay while paused: refused before anything is locked, and the hold is not extended", async () => {
      const { draftId, intent, gw } = await paying("conn-a");
      for (let i = 0; i < DECLINE_LIMIT.perDraft; i++)
        await decline(intent.id, later(1));
      const before = (
        await db().select().from(drafts).where(eq(drafts.id, draftId))
      )[0];
      expect(
        await preparePayment(
          db(),
          draftId,
          intent.amountPence,
          gw,
          later(2),
          "conn-a",
        ),
      ).toEqual({ kind: "paused" });
      const after = (
        await db().select().from(drafts).where(eq(drafts.id, draftId))
      )[0];
      expect(after.status).toBe("draft");
      expect(after.lockedAt).toBeNull();
      expect(after.holdExpiresAt).toEqual(before.holdExpiresAt);
    });

    it("Pay when not paused locks as usual and remembers the connection that pressed it", async () => {
      const { draftId, intent, gw } = await paying("conn-a");
      expect(
        (
          await preparePayment(
            db(),
            draftId,
            intent.amountPence,
            gw,
            later(1),
            "conn-z",
          )
        ).kind,
      ).toBe("ok");
      const d = (
        await db().select().from(drafts).where(eq(drafts.id, draftId))
      )[0];
      expect(d.payConnection).toBe("conn-z");
    });

    it("the daily clean-up drops counts older than a day", async () => {
      const { intent } = await paying("conn-a");
      await decline(intent.id, now);
      await decline(intent.id, later(23 * 60));
      expect(await purgeDeclines(db(), later(24 * 60 + 1))).toBe(1);
      expect(await db().select().from(payDeclines)).toHaveLength(1);
    });
  },
);
