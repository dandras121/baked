// Team and access (§9.15): the people, Change access, Remove from the team, Edit, and Signed-in devices. At least one
// Owner is checked inside one transaction (§9.1); a removed person's sessions end with the row, so at once.
import { and, asc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import {
  checkMember,
  deviceLabel,
  deviceLine,
  invitedLine,
  type MemberErrors,
  type MemberInput,
  type Role,
} from "@/lib/admin/team";
import { conflictLine, memberChange } from "@/lib/admin/versions";
import type { connect } from "./client";
import { adminLog, adminSessions, teamMembers } from "./schema";

type Db = ReturnType<typeof connect>["db"];
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Member = typeof teamMembers.$inferSelect;
export type By = { id: number; name: string };

export type TeamPerson = {
  id: number;
  name: string;
  email: string;
  role: Role;
  version: number;
  /** An open invite (9.7f): sent when, and until when its link works; null for someone on the team. */
  invite: { at: Date; expiresAt: Date } | null;
};

export type TeamDevice = {
  key: string;
  memberId: number;
  name: string;
  device: string;
  place: string | null;
  lastUsedAt: Date;
};

const log = (db: Db | Tx, by: By, what: string, at: Date) =>
  db.insert(adminLog).values({ at, byName: by.name, area: "team", what });

/** The screen: everyone who can sign in (Owners first, then by joining), and every session still running. */
export async function teamScreen(db: Db, now = new Date()) {
  const people = await db
    .select({
      id: teamMembers.id,
      name: teamMembers.name,
      email: teamMembers.email,
      role: teamMembers.role,
      version: teamMembers.version,
      status: teamMembers.status,
      invitedAt: teamMembers.invitedAt,
      inviteExpiresAt: teamMembers.inviteExpiresAt,
    })
    .from(teamMembers)
    .where(inArray(teamMembers.status, ["active", "invited"]))
    .orderBy(
      sql`case when ${teamMembers.status} = 'invited' then 2 when ${teamMembers.role} = 'owner' then 0 else 1 end`,
      asc(teamMembers.createdAt),
      asc(teamMembers.id),
    );
  const devices = await db
    .select({
      key: adminSessions.idHash,
      memberId: adminSessions.memberId,
      name: teamMembers.name,
      device: adminSessions.device,
      place: adminSessions.place,
      lastUsedAt: adminSessions.lastUsedAt,
    })
    .from(adminSessions)
    .innerJoin(teamMembers, eq(teamMembers.id, adminSessions.memberId))
    .where(
      and(gt(adminSessions.expiresAt, now), eq(teamMembers.status, "active")),
    )
    .orderBy(sql`${adminSessions.lastUsedAt} desc`);
  return {
    people: people.map(
      ({ status, invitedAt, inviteExpiresAt, ...p }): TeamPerson => ({
        ...p,
        role: p.role as Role,
        invite:
          status === "invited"
            ? {
                at: invitedAt ?? new Date(0),
                expiresAt: inviteExpiresAt ?? new Date(0),
              }
            : null,
      }),
    ),
    devices: devices as TeamDevice[],
  };
}

export type TeamOutcome =
  | { kind: "saved" }
  | { kind: "conflict"; line: string; person: TeamPerson }
  | { kind: "last-owner" | "gone" | "self" | "taken" }
  | { kind: "invalid"; errors: MemberErrors };

const asPerson = (m: Member): TeamPerson => ({
  id: m.id,
  name: m.name,
  email: m.email,
  role: m.role as Role,
  version: m.version,
  invite: null,
});

/** Locks every active Owner row, so two Owners demoting or removing each other at once cannot leave none (§9.1). */
async function ownersLocked(tx: Tx) {
  const rows = await tx
    .select({ id: teamMembers.id })
    .from(teamMembers)
    .where(and(eq(teamMembers.role, "owner"), eq(teamMembers.status, "active")))
    .for("update");
  return rows.map((r) => r.id);
}

async function current(tx: Tx, id: number) {
  const [m] = await tx
    .select()
    .from(teamMembers)
    .where(and(eq(teamMembers.id, id), eq(teamMembers.status, "active")))
    .for("update");
  return m ?? null;
}

/** Change access (§9.15): Helper ↔ Owner; never the last Owner to Helper; not yourself (“You” is a label). */
export async function changeRole(
  db: Db,
  by: By,
  id: number,
  role: Role,
  seenVersion: number,
  now = new Date(),
): Promise<TeamOutcome> {
  if (id === by.id) return { kind: "self" };
  return db.transaction(async (tx) => {
    const owners = await ownersLocked(tx);
    const m = await current(tx, id);
    if (!m) return { kind: "gone" } as const;
    if (m.version !== seenVersion)
      return {
        kind: "conflict",
        line: conflictLine(m.changedBy, m.changedAt),
        person: asPerson(m),
      } as const;
    if (m.role === role) return { kind: "saved" } as const;
    if (m.role === "owner" && owners.filter((o) => o !== id).length === 0)
      return { kind: "last-owner" } as const;
    await tx
      .update(teamMembers)
      .set({
        role,
        version: m.version + 1,
        changedBy: memberChange(by.name),
        changedAt: now,
      })
      .where(eq(teamMembers.id, id));
    await log(tx, by, `${m.name}: ${m.role} → ${role}`, now);
    return { kind: "saved" } as const;
  });
}

/**
 * Remove from the team (§9.15): the row goes, and with it every session and sign-in code, so that person is signed
 * out everywhere at once. Never yourself, never the last Owner. HISTORY keeps the name as it was.
 */
export async function removeMember(
  db: Db,
  by: By,
  id: number,
  now = new Date(),
): Promise<TeamOutcome> {
  if (id === by.id) return { kind: "self" };
  return db.transaction(async (tx) => {
    const owners = await ownersLocked(tx);
    const m = await current(tx, id);
    if (!m) return { kind: "gone" } as const;
    if (m.role === "owner" && owners.filter((o) => o !== id).length === 0)
      return { kind: "last-owner" } as const;
    await tx.delete(teamMembers).where(eq(teamMembers.id, id));
    await log(tx, by, `${m.name} (${m.email}) removed from the team`, now);
    return { kind: "saved" } as const;
  });
}

/**
 * Edit a member (§9.15, 1801:13103): name and e-mail; a new address must not be on the team already. Sign-in codes go
 * to the new address from then on; their sessions stay.
 */
export async function editMember(
  db: Db,
  by: By,
  id: number,
  input: MemberInput,
  seenVersion: number,
  now = new Date(),
): Promise<TeamOutcome> {
  const r = checkMember(input);
  if (!r.ok) return { kind: "invalid", errors: r.errors };
  return db.transaction(async (tx) => {
    const m = await current(tx, id);
    if (!m) return { kind: "gone" } as const;
    if (m.version !== seenVersion)
      return {
        kind: "conflict",
        line: conflictLine(m.changedBy, m.changedAt),
        person: asPerson(m),
      } as const;
    const [other] = await tx
      .select({ id: teamMembers.id })
      .from(teamMembers)
      .where(and(eq(teamMembers.email, r.value.email), ne(teamMembers.id, id)));
    if (other) return { kind: "taken" } as const;
    if (m.name === r.value.name && m.email === r.value.email)
      return { kind: "saved" } as const;
    await tx
      .update(teamMembers)
      .set({
        name: r.value.name,
        email: r.value.email,
        version: m.version + 1,
        changedBy: memberChange(by.name),
        changedAt: now,
      })
      .where(eq(teamMembers.id, id));
    await log(
      tx,
      by,
      `${m.name} (${m.email}) → ${r.value.name} (${r.value.email})`,
      now,
    );
    return { kind: "saved" } as const;
  });
}

/** Sign out one device (§9.15): its session is deleted, so it ends at once. Whose it was, for the log. */
export async function signOutDevice(
  db: Db,
  by: By,
  key: string,
  now = new Date(),
): Promise<"done" | "gone"> {
  const [s] = await db
    .delete(adminSessions)
    .where(eq(adminSessions.idHash, String(key)))
    .returning({
      memberId: adminSessions.memberId,
      device: adminSessions.device,
    });
  if (!s) return "gone";
  const [m] = await db
    .select({ name: teamMembers.name })
    .from(teamMembers)
    .where(eq(teamMembers.id, s.memberId));
  await log(
    db,
    by,
    `Signed out ${m?.name ?? "someone"}'s ${s.device || "device"}`,
    now,
  );
  return "done";
}

/** What the screen shows (strings worked out on the server, so the client needs no clock). */
export type TeamView = {
  /** People on the team (they can sign in), for “{n} people can sign in”. */
  active: number;
  people: (Omit<TeamPerson, "invite"> & {
    you: boolean;
    /** “Invited 2 Dec” (· the link has run out) for an open invite; null for someone on the team. */
    invited: string | null;
  })[];
  devices: { key: string; label: string; line: string; current: boolean }[];
};

export async function teamView(
  db: Db,
  me: { memberId: number; sessionKey: string },
  now = new Date(),
): Promise<TeamView> {
  const { people, devices } = await teamScreen(db, now);
  const mine = (d: TeamDevice) => d.memberId === me.memberId;
  const ordered = [
    ...devices.filter((d) => d.key === me.sessionKey),
    ...devices.filter((d) => d.key !== me.sessionKey && mine(d)),
    ...devices.filter((d) => !mine(d)),
  ];
  return {
    active: people.filter((p) => !p.invite).length,
    people: people.map(({ invite, ...p }) => ({
      ...p,
      you: p.id === me.memberId,
      invited: invite ? invitedLine(invite.at, invite.expiresAt, now) : null,
    })),
    devices: ordered.map((d) => ({
      key: d.key,
      current: d.key === me.sessionKey,
      label: deviceLabel({
        current: d.key === me.sessionKey,
        mine: mine(d),
        device: d.device,
        name: d.name,
      }),
      line: deviceLine(d.place, d.lastUsedAt, now),
    })),
  };
}
