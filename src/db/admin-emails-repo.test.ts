import { eq, like } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EMAIL_ROWS, TEST_SENDS, switchSaved } from "@/lib/admin/emails";
import type { Outgoing, Transport } from "@/lib/mail/transport";
import { INITIAL_SETTINGS } from "@/lib/settings";
import { sendTestMail } from "./admin-emails-repo";
import { connect } from "./client";
import {
  DEFAULT_YEAR_NOTE,
  readMailSettings,
  updateMailSettings,
} from "./mail-settings-repo";
import { mailSends } from "./schema";
import { ensureSettings } from "./settings-repo";

const url = process.env.TEST_DATABASE_URL;
const origin = "https://bakedbylinda.co.uk";

describe.skipIf(!url)("database: Emails · Send me a test (§9.16)", () => {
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

  beforeAll(async () => {
    await migrate(db(), { migrationsFolder: "drizzle" });
    await ensureSettings(db(), INITIAL_SETTINGS);
  });
  beforeEach(async () => {
    sent.length = 0;
    await db().delete(mailSends).where(like(mailSends.key, "test:%"));
  });
  afterAll(async () => {
    await db().delete(mailSends).where(like(mailSends.key, "test:%"));
    await updateMailSettings(db(), {
      signOff: "Linda",
      yearNote: DEFAULT_YEAR_NOTE,
    });
    await conn?.close();
  });

  it("offers every listed send but 5b — twelve", () => {
    expect(TEST_SENDS.map((r) => r.id)).toEqual(
      EMAIL_ROWS.map((r) => r.id).filter((id) => id !== "5b"),
    );
    expect(TEST_SENDS).toHaveLength(12);
  });

  it.each(TEST_SENDS.map((r) => [r.id, r.name]))(
    "sends e-mail %s (%s) with “[Test] ” and sample data to the person, under a test key",
    async (id) => {
      const now = new Date(Date.UTC(2026, 11, 1, 11, 0));
      const r = await sendTestMail(
        db(),
        outbox,
        origin,
        id,
        "linda@example.com",
        now,
      );
      expect(r).toBe("sent");
      const mine = sent.filter((m) => m.to === "linda@example.com");
      expect(mine).toHaveLength(1);
      expect(mine[0].subject.startsWith("[Test] ")).toBe(true);
      expect(mine[0].stream).toBe("transactional");
      const [row] = await db()
        .select()
        .from(mailSends)
        .where(eq(mailSends.key, `test:${id}:${now.getTime()}`));
      expect(row.status).toBe("sent");
      expect(row.subject?.startsWith("[Test] ")).toBe(true);
    },
  );

  it("shows the saved sign-off and the saved “A year later” note", async () => {
    await updateMailSettings(db(), {
      signOff: "Linda x",
      yearNote: "Another birthday coming?",
    });
    await sendTestMail(db(), outbox, origin, "5", "linda@example.com");
    expect(sent[0].text).toContain("Another birthday coming?");
    expect(sent[0].text).toContain("— Linda x");
    await updateMailSettings(db(), { signOff: "" });
    await sendTestMail(db(), outbox, origin, "6", "linda@example.com");
    expect(sent[1].text).not.toMatch(/^— /m);
  });

  it("refuses 5b and unknown ids", async () => {
    expect(
      await sendTestMail(db(), outbox, origin, "5b", "linda@example.com"),
    ).toBe("unknown");
    expect(
      await sendTestMail(db(), outbox, origin, "99", "linda@example.com"),
    ).toBe("unknown");
    expect(sent).toHaveLength(0);
  });

  it("a switch turned back on sends nothing late (e-mail 5 starts afresh)", async () => {
    const off = new Date(Date.UTC(2026, 11, 1, 9));
    const on = new Date(Date.UTC(2026, 11, 3, 9));
    await updateMailSettings(db(), { yearLater: false }, off);
    await updateMailSettings(db(), { yearLater: true }, on);
    const m = await readMailSettings(db());
    expect(m.yearLater).toBe(true);
    expect(m.yearLaterSince.toISOString()).toBe(on.toISOString());
    expect(switchSaved("yearLater", false)).toBe(
      "Saved — no more A year later e-mails until you turn it back on",
    );
  });
});
