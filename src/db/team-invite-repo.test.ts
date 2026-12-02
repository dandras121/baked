import { eq, like } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { TEAM_WORDS } from "@/lib/admin/team";
import { connect } from "./client";
import { adminLog, adminSessions, mailSends, teamMembers } from "./schema";
import { teamView } from "./team-admin-repo";
import {
  invite,
  joinTeam,
  openInvite,
  resendInvite,
  withdrawInvite,
} from "./team-invite-repo";

const url = process.env.TEST_DATABASE_URL;
const DOMAIN = "invitetest.example";
const ORIGIN = "https://bbl.test";
const DAY = 86_400_000;

describe.skipIf(!url)("database: invites (§9.15, §8.3, §9.2)", () => {
  const conn = url ? connect(url) : null;
  const db = () => conn!.db;
  const now = new Date("2026-12-02T10:00:00Z");
  const by = { id: 0, name: "Linda Test" };
  const device = { name: "Safari on iPhone", place: "Bathgate" };

  const clean = async () => {
    await db()
      .delete(teamMembers)
      .where(like(teamMembers.email, `%@${DOMAIN}`));
    await db()
      .delete(mailSends)
      .where(like(mailSends.to, `%@${DOMAIN}`));
  };
  /** The token of the newest invite e-mail to an address (the link's last part). */
  async function tokenFor(email: string) {
    const rows = await db()
      .select()
      .from(mailSends)
      .where(eq(mailSends.to, email))
      .orderBy(mailSends.id);
    const d = rows.at(-1)!.data as { view: { link: string } };
    return d.view.link.split("/").at(-1)!;
  }

  beforeAll(async () => {
    await migrate(db(), { migrationsFolder: "drizzle" });
  });
  beforeEach(clean);
  afterAll(async () => {
    await clean();
    await db()
      .delete(adminLog)
      .where(like(adminLog.what, `%${DOMAIN}%`));
    await conn?.close();
  });

  it("Invite someone: an invited row, the e-mail with a 7-day link; not counted as signing in", async () => {
    const email = `fiona@${DOMAIN}`;
    expect(
      await invite(
        db(),
        by,
        { name: "Fiona Watt", email: "Fiona@" + DOMAIN, role: "helper" },
        ORIGIN,
        now,
      ),
    ).toEqual({ kind: "sent", email });
    const [m] = await db()
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.email, email));
    expect(m).toMatchObject({
      status: "invited",
      role: "helper",
      inviteSends: 1,
    });
    expect(m.inviteExpiresAt!.getTime() - now.getTime()).toBe(7 * DAY);
    const [mail] = await db()
      .select()
      .from(mailSends)
      .where(eq(mailSends.to, email));
    expect(mail.key).toBe(`team-invite:${m.id}:1`);
    expect(mail.data).toMatchObject({
      kind: "team-invite",
      view: {
        inviter: "Linda",
        link: expect.stringMatching(
          /^https:\/\/bbl\.test\/admin\/join\/[\w-]{40,}$/,
        ),
      },
    });
    // Only the hash is kept on the row.
    expect(m.inviteHash).not.toContain(await tokenFor(email));
    const view = await teamView(db(), { memberId: 0, sessionKey: "" }, now);
    const row = view.people.find((p) => p.email === email)!;
    expect(row.invited).toBe("Invited 2 Dec");
    expect(view.active).toBe(view.people.filter((p) => !p.invited).length);
  });

  it("an address on the team or already invited is refused, and nothing is sent", async () => {
    await db()
      .insert(teamMembers)
      .values({ name: "Ann Active", email: `ann@${DOMAIN}`, role: "helper" });
    await invite(
      db(),
      by,
      { name: "Fiona Watt", email: `fiona@${DOMAIN}`, role: "helper" },
      ORIGIN,
      now,
    );
    expect(
      await invite(
        db(),
        by,
        { name: "Ann", email: `ANN@${DOMAIN}`, role: "owner" },
        ORIGIN,
        now,
      ),
    ).toEqual({ kind: "already-on", first: "Ann" });
    expect(
      await invite(
        db(),
        by,
        { name: "Fi", email: `fiona@${DOMAIN}`, role: "owner" },
        ORIGIN,
        now,
      ),
    ).toEqual({ kind: "already-invited", first: "Fiona" });
    expect(TEAM_WORDS.alreadyInvited("Fiona")).toBe(
      "Fiona already has an invite — use Resend.",
    );
    const sent = await db()
      .select()
      .from(mailSends)
      .where(like(mailSends.to, `%@${DOMAIN}`));
    expect(sent).toHaveLength(1);
    expect(
      await invite(
        db(),
        by,
        { name: "Fi", email: `x@${DOMAIN}`, role: "" },
        ORIGIN,
        now,
      ),
    ).toMatchObject({ kind: "invalid", errors: { role: TEAM_WORDS.role } });
  });

  it("opening the link changes nothing; Join the team signs in once; then the link is used up", async () => {
    const email = `iona@${DOMAIN}`;
    await invite(
      db(),
      by,
      { name: "Iona Bell", email, role: "owner" },
      ORIGIN,
      now,
    );
    const token = await tokenFor(email);
    expect(await openInvite(db(), token, now)).toEqual({
      name: "Iona Bell",
      email,
      role: "owner",
    });
    expect(await openInvite(db(), token, now)).not.toBeNull();
    const [still] = await db()
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.email, email));
    expect(still.status).toBe("invited");

    const r = await joinTeam(db(), token, device, ORIGIN, now);
    expect(r.kind).toBe("ok");
    const [m] = await db()
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.email, email));
    expect(m).toMatchObject({ status: "active", inviteHash: null });
    const sessions = await db()
      .select()
      .from(adminSessions)
      .where(eq(adminSessions.memberId, m.id));
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      device: "Safari on iPhone",
      place: "Bathgate",
    });
    expect(sessions[0].expiresAt.getTime() - now.getTime()).toBe(30 * DAY);

    expect(await openInvite(db(), token, now)).toBeNull();
    expect(await joinTeam(db(), token, device, ORIGIN, now)).toEqual({
      kind: "gone",
    });
    // The e-mail no longer holds a working link.
    expect(await tokenFor(email)).toBe("ended");
  });

  it("a link runs out after 7 days", async () => {
    const email = `ross@${DOMAIN}`;
    await invite(
      db(),
      by,
      { name: "Ross Kerr", email, role: "helper" },
      ORIGIN,
      now,
    );
    const token = await tokenFor(email);
    const later = new Date(now.getTime() + 7 * DAY);
    expect(
      await openInvite(db(), token, new Date(later.getTime() - 1000)),
    ).not.toBeNull();
    expect(await openInvite(db(), token, later)).toBeNull();
    expect(await joinTeam(db(), token, device, ORIGIN, later)).toEqual({
      kind: "gone",
    });
    const view = await teamView(db(), { memberId: 0, sessionKey: "" }, later);
    expect(view.people.find((p) => p.email === email)!.invited).toBe(
      "Invited 2 Dec · the link has run out",
    );
  });

  it("Resend: a new link and e-mail, the earlier link stops working; Withdraw: the row and its link go", async () => {
    const email = `cal@${DOMAIN}`;
    await invite(
      db(),
      by,
      { name: "Cal Moore", email, role: "helper" },
      ORIGIN,
      now,
    );
    const first = await tokenFor(email);
    const [m] = await db()
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.email, email));
    const later = new Date(now.getTime() + 8 * DAY);
    expect(await resendInvite(db(), by, m.id, ORIGIN, later)).toEqual({
      kind: "sent",
      email,
    });
    const second = await tokenFor(email);
    expect(second).not.toBe(first);
    expect(await openInvite(db(), first, later)).toBeNull();
    expect(await openInvite(db(), second, later)).not.toBeNull();
    const mails = await db()
      .select()
      .from(mailSends)
      .where(eq(mailSends.to, email))
      .orderBy(mailSends.id);
    expect(mails.map((x) => x.key)).toEqual([
      `team-invite:${m.id}:1`,
      `team-invite:${m.id}:2`,
    ]);
    expect((mails[0].data as { view: { link: string } }).view.link).toBe(
      `${ORIGIN}/admin/join/ended`,
    );

    expect(await withdrawInvite(db(), by, m.id, ORIGIN, later)).toBe("done");
    expect(await openInvite(db(), second, later)).toBeNull();
    expect(await withdrawInvite(db(), by, m.id, ORIGIN, later)).toBe("gone");
    expect(await resendInvite(db(), by, m.id, ORIGIN, later)).toEqual({
      kind: "gone",
    });
  });

  it("someone on the team cannot be withdrawn or re-invited through these", async () => {
    const [a] = await db()
      .insert(teamMembers)
      .values({ name: "Ann Active", email: `ann@${DOMAIN}`, role: "helper" })
      .returning();
    expect(await withdrawInvite(db(), by, a.id, ORIGIN, now)).toBe("gone");
    expect(await resendInvite(db(), by, a.id, ORIGIN, now)).toEqual({
      kind: "gone",
    });
    const [still] = await db()
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.id, a.id));
    expect(still.status).toBe("active");
  });
});
