// Invites (§9.15 Invite someone, §8.3 Team invite, §9.2 Invited person): an invited row can sign in only through its
// link, and only by pressing Join the team (opening the link changes nothing, §8.4). The token is kept as a hash; a
// Resend replaces it, so the earlier link stops working; Withdraw removes the row.
import { and, eq, like } from "drizzle-orm";
import { newSessionId, SIGN_IN, sessionHash } from "@/lib/admin/sign-in";
import {
  checkInvite,
  firstName,
  INVITE,
  type InviteErrors,
  type InviteInput,
  type Role,
} from "@/lib/admin/team";
import { memberChange } from "@/lib/admin/versions";
import type { connect } from "./client";
import { queueMail } from "./mail-repo";
import { adminLog, adminSessions, mailSends, teamMembers } from "./schema";
import type { By } from "./team-admin-repo";

type Db = ReturnType<typeof connect>["db"];
const DAY = 86_400_000;

export type InviteOutcome =
  | { kind: "sent"; email: string }
  | { kind: "already-on" | "already-invited"; first: string }
  | { kind: "gone" }
  | { kind: "invalid"; errors: InviteErrors };

const linkFor = (origin: string, token: string) =>
  `${origin}/admin/join/${token}`;

/** The earlier invite e-mails of a row lose their link once it no longer works (only the hash is kept, §8.4). */
async function forgetLinks(db: Db, id: number, origin: string) {
  const rows = await db
    .select({ id: mailSends.id, data: mailSends.data })
    .from(mailSends)
    .where(like(mailSends.key, `team-invite:${id}:%`));
  for (const r of rows) {
    const d = r.data as { kind: string; view: { inviter: string } };
    await db
      .update(mailSends)
      .set({
        data: {
          kind: "team-invite",
          view: { inviter: d.view.inviter, link: linkFor(origin, "ended") },
        },
      })
      .where(eq(mailSends.id, r.id));
  }
}

/** A fresh link for an invited row and its e-mail, queued under its own key (one per send). */
async function sendInvite(
  db: Db,
  by: By,
  id: number,
  origin: string,
  now: Date,
) {
  const token = newSessionId().id;
  const [m] = await db
    .update(teamMembers)
    .set({
      inviteHash: sessionHash(token),
      invitedAt: now,
      inviteExpiresAt: new Date(now.getTime() + INVITE.days * DAY),
      invitedBy: by.name,
    })
    .where(and(eq(teamMembers.id, id), eq(teamMembers.status, "invited")))
    .returning();
  if (!m) return null;
  const [{ n }] = await db
    .update(teamMembers)
    .set({ inviteSends: m.inviteSends + 1 })
    .where(eq(teamMembers.id, id))
    .returning({ n: teamMembers.inviteSends });
  await queueMail(
    db,
    {
      key: `team-invite:${id}:${n}`,
      template: "alert",
      data: {
        kind: "team-invite",
        view: { inviter: firstName(by.name), link: linkFor(origin, token) },
      },
      to: m.email,
      deadline: new Date(now.getTime() + INVITE.days * DAY),
    },
    now,
  );
  return m;
}

/**
 * Invite someone (§9.15): Name · e-mail · role → an invited row and the invite e-mail. An address already on the
 * team, or already invited, is refused and nothing is sent.
 */
export async function invite(
  db: Db,
  by: By,
  input: InviteInput,
  origin: string,
  now = new Date(),
): Promise<InviteOutcome> {
  const r = checkInvite(input);
  if (!r.ok) return { kind: "invalid", errors: r.errors };
  const [added] = await db
    .insert(teamMembers)
    .values({
      name: r.value.name,
      email: r.value.email,
      role: r.value.role,
      status: "invited",
      changedBy: memberChange(by.name),
      changedAt: now,
    })
    .onConflictDoNothing({ target: teamMembers.email })
    .returning();
  if (!added) {
    const [m] = await db
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.email, r.value.email));
    if (!m) return { kind: "gone" };
    return {
      kind: m.status === "active" ? "already-on" : "already-invited",
      first: firstName(m.name),
    };
  }
  await sendInvite(db, by, added.id, origin, now);
  await db.insert(adminLog).values({
    at: now,
    byName: by.name,
    area: "team",
    what: `Invited ${added.name} (${added.email}) as ${added.role}`,
  });
  return { kind: "sent", email: added.email };
}

/** Resend (§9.15): a new link for 7 days and a new e-mail; the earlier link stops working. */
export async function resendInvite(
  db: Db,
  by: By,
  id: number,
  origin: string,
  now = new Date(),
): Promise<InviteOutcome> {
  await forgetLinks(db, Number(id), origin);
  const m = await sendInvite(db, by, Number(id), origin, now);
  if (!m) return { kind: "gone" };
  await db.insert(adminLog).values({
    at: now,
    byName: by.name,
    area: "team",
    what: `Sent ${m.name} (${m.email}) a new invite`,
  });
  return { kind: "sent", email: m.email };
}

/** Withdraw (§9.15): the invited row goes, and its link with it. */
export async function withdrawInvite(
  db: Db,
  by: By,
  id: number,
  origin: string,
  now = new Date(),
): Promise<"done" | "gone"> {
  const [m] = await db
    .delete(teamMembers)
    .where(
      and(eq(teamMembers.id, Number(id)), eq(teamMembers.status, "invited")),
    )
    .returning();
  if (!m) return "gone";
  await forgetLinks(db, m.id, origin);
  await db.insert(adminLog).values({
    at: now,
    byName: by.name,
    area: "team",
    what: `Withdrew the invite of ${m.name} (${m.email})`,
  });
  return "done";
}

export type OpenInvite = { name: string; email: string; role: Role };

/** The Join page (§9.2): what an open link is for — or null when used, withdrawn, replaced or run out. Reads only. */
export async function openInvite(
  db: Db,
  token: string,
  now = new Date(),
): Promise<OpenInvite | null> {
  if (!token || token.length > 200) return null;
  const [m] = await db
    .select()
    .from(teamMembers)
    .where(
      and(
        eq(teamMembers.inviteHash, sessionHash(token)),
        eq(teamMembers.status, "invited"),
      ),
    );
  if (!m || !m.inviteExpiresAt || m.inviteExpiresAt <= now) return null;
  return { name: m.name, email: m.email, role: m.role as Role };
}

/** Join the team (§9.2): the row becomes active and this device is signed in, in one step; the link is used up. */
export async function joinTeam(
  db: Db,
  token: string,
  device: { name: string; place: string | null },
  origin: string,
  now = new Date(),
): Promise<{ kind: "ok"; sessionId: string } | { kind: "gone" }> {
  if (!token || token.length > 200) return { kind: "gone" };
  const done = await db.transaction(async (tx) => {
    const [m] = await tx
      .select()
      .from(teamMembers)
      .where(
        and(
          eq(teamMembers.inviteHash, sessionHash(token)),
          eq(teamMembers.status, "invited"),
        ),
      )
      .for("update");
    if (!m || !m.inviteExpiresAt || m.inviteExpiresAt <= now) return null;
    await tx
      .update(teamMembers)
      .set({
        status: "active",
        inviteHash: null,
        inviteExpiresAt: null,
        version: m.version + 1,
        changedBy: memberChange(m.name),
        changedAt: now,
      })
      .where(eq(teamMembers.id, m.id));
    const { id, hash } = newSessionId();
    await tx.insert(adminSessions).values({
      idHash: hash,
      memberId: m.id,
      createdAt: now,
      expiresAt: new Date(now.getTime() + SIGN_IN.sessionDays * DAY),
      lastUsedAt: now,
      device: device.name,
      place: device.place,
    });
    await tx.insert(adminLog).values({
      at: now,
      byName: m.name,
      area: "team",
      what: `${m.name} (${m.email}) joined the team as ${m.role}`,
    });
    return { id: m.id, sessionId: id };
  });
  if (!done) return { kind: "gone" };
  await forgetLinks(db, done.id, origin);
  return { kind: "ok", sessionId: done.sessionId };
}
