import { migrate } from "drizzle-orm/postgres-js/migrator";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { londonInstant } from "@/lib/london-time";
import { INITIAL_SETTINGS } from "@/lib/settings";
import { connect } from "./client";
import {
  abandonIdleDrafts,
  closeDeadIntents,
  deadIntents,
} from "./job-sweeps-repo";
import { JOBS, REPEATING, runDueJobs, runRepeatingJobs } from "./jobs-repo";
import {
  closedIntents,
  deliveryAttempts,
  drafts,
  jobRuns,
  jobState,
  orderChanges,
  orders,
  paymentLinks,
} from "./schema";
import { ensureSettings } from "./settings-repo";

const url = process.env.TEST_DATABASE_URL;
const day = "2026-09-10";
const at = (h: number, m = 0) => londonInstant(day, h, m);

describe.skipIf(!url)(
  "database: the repeating jobs and their clean-ups (§12)",
  () => {
    const conn = url ? connect(url) : null;
    const db = () => conn!.db;
    let seq = 0;
    const cancelled: string[] = [];
    const gw = {
      cancel: async (id: string) => {
        cancelled.push(id);
      },
    };

    async function order(date: string, status = "confirmed") {
      seq++;
      const [r] = await db()
        .insert(orders)
        .values({
          number: `BBL-2026-8${String(seq).padStart(3, "0")}`,
          token: `sweep-${seq}-${Math.random()}`,
          date,
          earliestDate: date,
          handover: "delivery",
          deliveryWindow: "morning",
          address: "48 Preston Road",
          customerName: `Customer ${seq}`,
          email: `s${seq}@example.com`,
          kind: "catalogue",
          status,
          phone: "07700 900 000",
          consents: {},
          totalPence: 18500,
          amountReceivedPence: 18500,
          snapshot: {},
          confirmedAt: new Date("2026-09-01T10:00:00Z"),
        })
        .returning({ id: orders.id });
      return r.id;
    }
    async function link(
      orderId: number,
      pi: string,
      o: { status?: string; sentOn?: string; changeId?: number } = {},
    ) {
      await db()
        .insert(paymentLinks)
        .values({
          orderId,
          token: `link-${pi}`,
          purpose: "rest",
          amountPence: 5000,
          status: o.status ?? "open",
          paymentIntentId: pi,
          sentOn: o.sentOn ?? day,
          changeId: o.changeId ?? null,
        });
    }
    async function change(orderId: number, pi: string, status: string) {
      const [c] = await db()
        .insert(orderChanges)
        .values({
          orderId,
          by: "customer",
          changes: [],
          moneyKind: "up",
          moneyPence: 5500,
          newTotalPence: 24000,
          status,
          paymentIntentId: pi,
        })
        .returning({ id: orderChanges.id });
      return c.id;
    }

    beforeAll(async () => {
      await migrate(db(), { migrationsFolder: "drizzle" });
      await ensureSettings(db(), INITIAL_SETTINGS);
    });
    beforeEach(async () => {
      cancelled.length = 0;
      await db().delete(closedIntents);
      await db().delete(jobState);
      await db().delete(jobRuns);
      await db().delete(orders);
      await db()
        .delete(drafts)
        .where(inArray(drafts.customerName, ["Idle", "Fresh", "Paid"]));
    });
    afterAll(async () => {
      await db().delete(closedIntents);
      await db().delete(jobState);
      await db().delete(jobRuns);
      await db().delete(orders);
      await db()
        .delete(drafts)
        .where(inArray(drafts.customerName, ["Idle", "Fresh", "Paid"]));
      await conn?.close();
    });

    it("every 15 minutes: the PaymentIntents nobody can pay any more are cancelled once; open ones are left", async () => {
      const soon = await order("2026-09-11"); // the change window closed on 9 September
      const later = await order("2026-10-20");
      const old = await order("2026-08-01");
      const gone = await order("2026-10-20", "cancelled");
      await link(later, "pi_open");
      await link(later, "pi_withdrawn", { status: "withdrawn" });
      await link(later, "pi_paid", { status: "paid" });
      await link(gone, "pi_of_cancelled");
      await link(old, "pi_expired", { sentOn: "2026-08-05" }); // valid until 4 September
      await link(old, "pi_still_valid", { sentOn: "2026-08-20" }); // until 19 September
      const waiting = await change(soon, "pi_waiting_size_up", "pending");
      await change(later, "pi_pending_in_window", "pending");
      await change(later, "pi_dropped", "dropped");
      await link(old, "pi_waiting_change_link", {
        changeId: waiting,
        sentOn: day,
      });
      const [a] = await db()
        .insert(deliveryAttempts)
        .values({
          orderId: later,
          attempt: 1,
          day: "2026-09-08",
          choice: "collect",
        })
        .returning({ id: deliveryAttempts.id });
      await db()
        .update(deliveryAttempts)
        .set({ paymentIntentId: "pi_fee_after_collect" })
        .where(eq(deliveryAttempts.id, a.id));
      await db().insert(deliveryAttempts).values({
        orderId: later,
        attempt: 2,
        day: "2026-09-09",
        choice: "redeliver",
        paymentIntentId: "pi_fee_open",
      });

      expect((await deadIntents(db(), at(12))).sort()).toEqual([
        "pi_dropped",
        "pi_expired",
        "pi_fee_after_collect",
        "pi_of_cancelled",
        "pi_waiting_change_link",
        "pi_waiting_size_up",
        "pi_withdrawn",
      ]);
      expect(await closeDeadIntents(db(), gw, at(12))).toBe(7);
      expect(cancelled).toHaveLength(7);
      expect(await closeDeadIntents(db(), gw, at(12, 15))).toBe(0);
      expect(cancelled).toHaveLength(7);
    });

    it("every hour: drafts idle for 24 hours become abandoned and their PaymentIntent is cancelled", async () => {
      const [idle, fresh, paid] = await db()
        .insert(drafts)
        .values([
          {
            customerName: "Idle",
            status: "pending",
            paymentIntentId: `pi_idle_${Math.random()}`,
            lastActivityAt: new Date(at(12).getTime() - 25 * 3600_000),
          },
          {
            customerName: "Fresh",
            lastActivityAt: new Date(at(12).getTime() - 23 * 3600_000),
          },
          {
            customerName: "Paid",
            status: "confirmed",
            lastActivityAt: new Date(at(12).getTime() - 48 * 3600_000),
          },
        ])
        .returning({ id: drafts.id, pi: drafts.paymentIntentId });
      expect(await abandonIdleDrafts(db(), gw, at(12))).toBe(1);
      expect(cancelled).toEqual([idle.pi]);
      const status = async (id: string) =>
        (await db().select().from(drafts).where(eq(drafts.id, id)))[0].status;
      expect(await status(idle.id)).toBe("abandoned");
      expect(await status(fresh.id)).toBe("draft");
      expect(await status(paid.id)).toBe("confirmed");
    });

    it("each repeating job runs when its turn has come, and once when two ticks come at the same time", async () => {
      const names = REPEATING.map((j) => j.name);
      const both = await Promise.all([
        runRepeatingJobs(db(), null, at(12)),
        runRepeatingJobs(db(), null, at(12)),
      ]);
      expect(both.flatMap((r) => Object.keys(r)).sort()).toEqual(
        [...names].sort(),
      );
      expect(
        Object.keys(await runRepeatingJobs(db(), null, at(12, 1))),
      ).toEqual([]);
      expect(
        Object.keys(await runRepeatingJobs(db(), null, at(12, 10))),
      ).toEqual(["reconcile"]);
      // A tick a few seconds early still counts.
      expect(
        Object.keys(
          await runRepeatingJobs(
            db(),
            null,
            new Date(at(12, 15).getTime() - 20_000),
          ),
        ),
      ).toEqual(["close-dead-links"]);
      expect(Object.keys(await runRepeatingJobs(db(), null, at(13)))).toEqual(
        names,
      );
    });

    it("a failing job is not marked done, the next jobs still run, and the next tick runs it again", async () => {
      let fail = true;
      const boom = {
        name: "test-boom",
        hour: 3,
        run: async () => {
          if (fail) throw new Error("Stripe did not answer");
          return 1;
        },
      };
      JOBS.unshift(boom);
      try {
        const first = await runDueJobs(db(), at(4));
        expect(first["test-boom"]).toBeNull();
        expect(first["stale-uploads"]).toBe(0);
        const [s] = await db()
          .select()
          .from(jobState)
          .where(eq(jobState.job, "test-boom"));
        expect(s.error).toBe("Error: Stripe did not answer");
        fail = false;
        expect(await runDueJobs(db(), at(4, 1))).toEqual({ "test-boom": 1 });
        const [again] = await db()
          .select()
          .from(jobState)
          .where(eq(jobState.job, "test-boom"));
        expect([again.error, again.result]).toEqual([null, 1]);
      } finally {
        JOBS.splice(JOBS.indexOf(boom), 1);
      }
    });
  },
);
