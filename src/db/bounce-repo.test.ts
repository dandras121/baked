import { and, desc, eq, inArray, like } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, londonDate } from "@/lib/london-time";
import type { Outgoing, Sent, Transport } from "@/lib/mail/transport";
import { INITIAL_SETTINGS } from "@/lib/settings";
import { applyMailEvent, fixAndSend } from "./bounce-repo";
import { connect } from "./client";
import { emailHash, yearlyOptedIn } from "./consent-repo";
import { readLog } from "./email-log-repo";
import { processMail } from "./mail-repo";
import { consentEvents, enquiries, mailSends, orders } from "./schema";
import { ensureSettings } from "./settings-repo";

const url = process.env.TEST_DATABASE_URL;
const origin = "https://bakedbylinda.co.uk";
const TO = "mairi@bouncetest.example";
const stamp = String(Date.now()).slice(-6);

describe.skipIf(!url)(
  "database: bounces and Fix and send (§8.4, §9.16)",
  () => {
    const conn = url ? connect(url) : null;
    const db = () => conn!.db;
    const sent: Outgoing[] = [];
    const reactivated: string[] = [];
    let answer: Sent = { ok: true, id: "x" };
    const transport: Transport = {
      name: "postmark",
      async send(m) {
        sent.push(m);
        return answer.ok ? { ok: true, id: `pm-${Math.random()}` } : answer;
      },
      async reactivate(a) {
        reactivated.push(a);
      },
    };
    const now = new Date();
    const today = londonDate(now);
    let seq = 0;
    const made: number[] = [];
    const refs: string[] = [];

    async function order() {
      seq++;
      const [o] = await db()
        .insert(orders)
        .values({
          number: `BBL-2026-B${stamp}${seq}`,
          token: `bnc${seq}-${Math.random().toString(36).slice(2)}-padding`,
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
          paymentIntentId: `pi_bnc_${seq}_${Math.random().toString(36).slice(2, 8)}`,
          snapshot: {},
          confirmedAt: now,
        })
        .returning();
      made.push(o.id);
      return o;
    }

    async function send(key: string, template: string, providerId: string) {
      const [s] = await db()
        .insert(mailSends)
        .values({
          key,
          template,
          data: { sample: true },
          to: TO,
          status: "sent",
          providerId,
          subject: "Two days to go",
          deadline: new Date(now.getTime() + 86_400_000),
          createdAt: now,
          sentAt: now,
        })
        .returning();
      return s;
    }

    const row = async (id: number) =>
      (await db().select().from(mailSends).where(eq(mailSends.id, id)))[0];
    const alerts = (id: number) =>
      db()
        .select()
        .from(mailSends)
        .where(eq(mailSends.key, `alert:email-bounced:${id}`));
    const clean = async () => {
      await db()
        .delete(mailSends)
        .where(like(mailSends.to, "%bouncetest.example"));
      await db()
        .delete(mailSends)
        .where(like(mailSends.key, "alert:email-bounced:%"));
    };

    beforeAll(async () => {
      await migrate(db(), { migrationsFolder: "drizzle" });
      await ensureSettings(db(), INITIAL_SETTINGS);
    });
    beforeEach(async () => {
      sent.length = 0;
      reactivated.length = 0;
      answer = { ok: true, id: "x" };
      await clean();
    });
    afterAll(async () => {
      await clean();
      await db()
        .delete(consentEvents)
        .where(eq(consentEvents.emailHash, emailHash(TO)));
      if (made.length)
        await db().delete(orders).where(inArray(orders.id, made));
      if (refs.length)
        await db().delete(enquiries).where(inArray(enquiries.reference, refs));
      await conn?.close();
    });

    it("Delivered; a repeated or unknown answer changes nothing", async () => {
      const o = await order();
      const s = await send(
        `order:${o.id}:2:${o.date}`,
        "two-days-before",
        "pm-d1",
      );
      expect(
        await applyMailEvent(
          db(),
          { kind: "delivered", messageId: "pm-d1", at: now },
          now,
        ),
      ).toBe("applied");
      expect((await row(s.id)).status).toBe("delivered");
      expect(
        await applyMailEvent(
          db(),
          { kind: "delivered", messageId: "nope", at: now },
          now,
        ),
      ).toBe("unknown");
      expect(
        (await readLog(db(), now)).find((r) => r.id === s.id)?.result,
      ).toBe("Delivered");
    });

    it("a soft bounce is retried like a failure: queued again, no flag, no alert", async () => {
      const o = await order();
      const s = await send(
        `order:${o.id}:2:${o.date}`,
        "two-days-before",
        "pm-s1",
      );
      await applyMailEvent(
        db(),
        {
          kind: "bounce",
          severity: "soft",
          messageId: "pm-s1",
          at: now,
          description: "Mailbox full",
        },
        now,
      );
      const r = await row(s.id);
      expect(r.status).toBe("queued");
      expect(r.bounce).toBe("soft");
      expect(r.nextAttemptAt.getTime()).toBeGreaterThan(now.getTime());
      expect(
        (await db().select().from(orders).where(eq(orders.id, o.id)))[0]
          .emailBouncedAt,
      ).toBeNull();
      expect(await alerts(s.id)).toHaveLength(0);
    });

    it("a hard bounce: Bounced, the order flagged, Linda's alert once; Fix and send corrects, clears and resends", async () => {
      const o = await order();
      const s = await send(
        `order:${o.id}:2:${o.date}`,
        "two-days-before",
        "pm-h1",
      );
      const hard = {
        kind: "bounce",
        severity: "hard",
        messageId: "pm-h1",
        at: now,
        description: "No such user",
      } as const;
      await applyMailEvent(db(), hard, now);
      await applyMailEvent(db(), hard, now);
      expect((await row(s.id)).status).toBe("bounced");
      const [flagged] = await db()
        .select()
        .from(orders)
        .where(eq(orders.id, o.id));
      expect(flagged.emailBouncedAt).not.toBeNull();
      const a = await alerts(s.id);
      expect(a).toHaveLength(1);
      expect(a[0].data).toMatchObject({
        kind: "email-bounced",
        view: {
          name: "Mairi Sinclair",
          number: o.number,
          subject: "Two days to go",
        },
      });

      const line = (await readLog(db(), now)).find((r) => r.id === s.id)!;
      expect(line).toMatchObject({
        result: "Bounced",
        canAgain: false,
        canFix: true,
        to: TO,
      });

      expect(
        await fixAndSend(
          db(),
          transport,
          origin,
          s.id,
          "not an address",
          "Linda",
          now,
        ),
      ).toBe("invalid");
      const fixed = "mairi.sinclair@bouncetest.example";
      expect(
        await fixAndSend(
          db(),
          transport,
          origin,
          s.id,
          ` ${fixed} `,
          "Linda",
          now,
        ),
      ).toBe("sent");
      const [after] = await db()
        .select()
        .from(orders)
        .where(eq(orders.id, o.id));
      expect(after.email).toBe(fixed);
      expect(after.emailBouncedAt).toBeNull();
      expect(after.changedBy).toBe("member:Linda");
      expect(reactivated).toEqual([fixed]);
      // The bounce alert to Linda goes in the same round.
      expect(
        sent.map((m) => m.to).filter((t) => t !== "info@bakedbylinda.co.uk"),
      ).toEqual([fixed]);
      const again = await db()
        .select()
        .from(mailSends)
        .where(like(mailSends.key, `order:${o.id}:2:%:again:%`));
      expect(again).toHaveLength(1);
      expect(again[0].to).toBe(fixed);
      // Fixed: the bounced row offers nothing more, and a second Fix and send sends nothing.
      expect(
        (await readLog(db(), now)).find((r) => r.id === s.id)?.canFix,
      ).toBe(false);
      expect(
        await fixAndSend(db(), transport, origin, s.id, fixed, "Linda", now),
      ).toBe("gone");
    });

    it("an enquiry's bounce flags the enquiry; Fix and send corrects its address", async () => {
      const ref = `BBL-2026-E-B${Date.now() % 100000}`;
      refs.push(ref);
      await db()
        .insert(enquiries)
        .values({
          reference: ref,
          token: `bt-${ref}`,
          formKey: `bf-${ref}`,
          answers: {},
          name: "Neil Fraser",
          email: TO,
        });
      const s = await send(`enquiry:${ref}:6`, "enquiry-received", "pm-e1");
      await applyMailEvent(
        db(),
        { kind: "spam", messageId: "pm-e1", at: now },
        now,
      );
      const [e] = await db()
        .select()
        .from(enquiries)
        .where(eq(enquiries.reference, ref));
      expect(e.emailBouncedAt).not.toBeNull();
      expect((await alerts(s.id))[0].data).toMatchObject({
        view: { name: "Neil Fraser", number: null },
      });
      const fixed = "neil@bouncetest.example";
      const r = await fixAndSend(
        db(),
        transport,
        origin,
        s.id,
        fixed,
        "Linda",
        now,
      );
      expect(["sent", "failed"]).toContain(r);
      const [e2] = await db()
        .select()
        .from(enquiries)
        .where(eq(enquiries.reference, ref));
      expect(e2.email).toBe(fixed);
      expect(e2.emailBouncedAt).toBeNull();
    });

    it("a spam complaint on e-mail 5 only unsubscribes the address: no flag, no alert", async () => {
      const o = await order();
      const s = await send(`order:${o.id}:5:${today}`, "year-later", "pm-y1");
      await applyMailEvent(
        db(),
        { kind: "spam", messageId: "pm-y1", at: now },
        now,
      );
      expect((await row(s.id)).bounce).toBe("spam");
      expect(await yearlyOptedIn(db(), emailHash(TO))).toBe(false);
      const [ev] = await db()
        .select()
        .from(consentEvents)
        .where(
          and(
            eq(consentEvents.emailHash, emailHash(TO)),
            eq(consentEvents.reason, "complaint"),
          ),
        )
        .orderBy(desc(consentEvents.id));
      expect(ev.kind).toBe("out");
      expect(
        (await db().select().from(orders).where(eq(orders.id, o.id)))[0]
          .emailBouncedAt,
      ).toBeNull();
      expect(await alerts(s.id)).toHaveLength(0);
    });

    it("Postmark refusing an inactive address is a hard bounce at once, with no retries", async () => {
      const o = await order();
      const [q] = await db()
        .insert(mailSends)
        .values({
          key: `order:${o.id}:2:${o.date}`,
          template: "two-days-before",
          data: { sample: true },
          to: TO,
          deadline: new Date(now.getTime() + 86_400_000),
          nextAttemptAt: now,
          createdAt: now,
        })
        .returning();
      answer = {
        ok: false,
        error: "406 406 inactive",
        retry: false,
        inactive: true,
      };
      await processMail(db(), transport, origin, now, 1);
      const r = await row(q.id);
      expect(r.status).toBe("bounced");
      expect(r.bounce).toBe("inactive");
      expect(r.subject).toBeTruthy();
      expect(
        (await db().select().from(orders).where(eq(orders.id, o.id)))[0]
          .emailBouncedAt,
      ).not.toBeNull();
      expect(await alerts(q.id)).toHaveLength(1);
    });
  },
);
