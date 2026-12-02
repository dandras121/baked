import { and, eq, inArray, like } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sessionHash } from "@/lib/admin/sign-in";
import { connect } from "./client";
import { adminLog, adminSessions, teamMembers } from "./schema";
import {
  changeRole,
  editMember,
  removeMember,
  signOutDevice,
  teamScreen,
} from "./team-admin-repo";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("database: Team and access (§9.15, §9.1)", () => {
  const conn = url ? connect(url) : null;
  const db = () => conn!.db;
  const now = new Date();
  /** Active Owners already in the test database: Helpers while these tests run, Owners again afterwards. */
  let others: number[] = [];

  async function member(name: string, role: "owner" | "helper") {
    const [m] = await db()
      .insert(teamMembers)
      .values({
        name,
        email: `${name.toLowerCase().replace(/\s+/g, ".")}@teamtest.example`,
        role,
      })
      .returning();
    return m;
  }
  async function session(memberId: number, device: string, lastUsedAt = now) {
    const id = `s-${Math.random()}`;
    await db()
      .insert(adminSessions)
      .values({
        idHash: sessionHash(id),
        memberId,
        createdAt: now,
        expiresAt: new Date(now.getTime() + 86_400_000),
        lastUsedAt,
        device,
        place: "Winchburgh",
      });
    return sessionHash(id);
  }
  const clean = () =>
    db()
      .delete(teamMembers)
      .where(like(teamMembers.email, "%@teamtest.example"));

  beforeAll(async () => {
    await migrate(db(), { migrationsFolder: "drizzle" });
    others = (
      await db()
        .update(teamMembers)
        .set({ role: "helper" })
        .where(
          and(eq(teamMembers.role, "owner"), eq(teamMembers.status, "active")),
        )
        .returning({ id: teamMembers.id })
    ).map((r) => r.id);
  });
  beforeEach(clean);
  afterAll(async () => {
    await clean();
    if (others.length)
      await db()
        .update(teamMembers)
        .set({ role: "owner" })
        .where(inArray(teamMembers.id, others));
    await db()
      .delete(adminLog)
      .where(like(adminLog.what, "%teamtest.example%"));
    await conn?.close();
  });

  it("the screen: Owners first, then Helpers; every running session with its person", async () => {
    const fiona = await member("Fiona Watt", "helper");
    const linda = await member("Linda Test", "owner");
    await session(fiona.id, "Safari on iPhone");
    const { people, devices } = await teamScreen(db(), now);
    const ours = people.filter((p) => p.email.endsWith("@teamtest.example"));
    expect(ours.map((p) => p.name)).toEqual(["Linda Test", "Fiona Watt"]);
    expect(devices.find((d) => d.memberId === fiona.id)).toMatchObject({
      name: "Fiona Watt",
      device: "Safari on iPhone",
      place: "Winchburgh",
    });
    expect(linda.role).toBe("owner");
  });

  it("Change access: Helper → Owner and back; an old version is refused with who and when", async () => {
    const linda = await member("Linda Test", "owner");
    const fiona = await member("Fiona Watt", "helper");
    const by = { id: linda.id, name: "Linda Test" };
    expect(await changeRole(db(), by, fiona.id, "owner", 1, now)).toEqual({
      kind: "saved",
    });
    const r = await changeRole(db(), by, fiona.id, "helper", 1, now);
    expect(r).toMatchObject({
      kind: "conflict",
      person: { role: "owner", version: 2 },
    });
    expect((r as { line: string }).line).toMatch(
      /^Linda Test changed this at \d/,
    );
    expect(await changeRole(db(), by, fiona.id, "helper", 2, now)).toEqual({
      kind: "saved",
    });
    expect(await changeRole(db(), by, linda.id, "helper", 1, now)).toEqual({
      kind: "self",
    });
  });

  it("at least one Owner: the last cannot be made a Helper or removed — also when two Owners act at once", async () => {
    const a = await member("Ann Owner", "owner");
    const b = await member("Bea Owner", "owner");
    const both = await Promise.all([
      changeRole(db(), { id: a.id, name: "Ann Owner" }, b.id, "helper", 1, now),
      changeRole(db(), { id: b.id, name: "Bea Owner" }, a.id, "helper", 1, now),
    ]);
    expect(both.map((r) => r.kind).sort()).toEqual(["last-owner", "saved"]);
    const owners = await db()
      .select()
      .from(teamMembers)
      .where(
        and(
          like(teamMembers.email, "%@teamtest.example"),
          eq(teamMembers.role, "owner"),
        ),
      );
    expect(owners).toHaveLength(1);
    const helper = await member("Cal Helper", "helper");
    expect(
      await removeMember(
        db(),
        { id: helper.id, name: "Cal" },
        owners[0].id,
        now,
      ),
    ).toEqual({ kind: "last-owner" });
  });

  it("Remove from the team: signed out everywhere at once; never yourself; logged", async () => {
    const linda = await member("Linda Test", "owner");
    const fiona = await member("Fiona Watt", "helper");
    await session(fiona.id, "Safari on iPhone");
    await session(fiona.id, "Chrome on Android");
    const by = { id: linda.id, name: "Linda Test" };
    expect(await removeMember(db(), by, linda.id, now)).toEqual({
      kind: "self",
    });
    expect(await removeMember(db(), by, fiona.id, now)).toEqual({
      kind: "saved",
    });
    expect(
      await db()
        .select()
        .from(adminSessions)
        .where(eq(adminSessions.memberId, fiona.id)),
    ).toHaveLength(0);
    expect(await removeMember(db(), by, fiona.id, now)).toEqual({
      kind: "gone",
    });
    const [l] = await db()
      .select()
      .from(adminLog)
      .where(
        like(
          adminLog.what,
          "Fiona Watt (fiona.watt@teamtest.example) removed%",
        ),
      );
    expect(l).toMatchObject({ byName: "Linda Test", area: "team" });
  });

  it("Edit: name and address; an address on the team already is refused; sessions stay", async () => {
    const linda = await member("Linda Test", "owner");
    const fiona = await member("Fiona Watt", "helper");
    await session(fiona.id, "Safari on iPhone");
    const by = { id: linda.id, name: "Linda Test" };
    expect(
      await editMember(
        db(),
        by,
        fiona.id,
        { name: "F", email: "nope" },
        1,
        now,
      ),
    ).toMatchObject({
      kind: "invalid",
      errors: { name: expect.any(String), email: expect.any(String) },
    });
    expect(
      await editMember(
        db(),
        by,
        fiona.id,
        { name: "Fiona Kerr", email: "LINDA.TEST@teamtest.example" },
        1,
        now,
      ),
    ).toEqual({ kind: "taken" });
    expect(
      await editMember(
        db(),
        by,
        fiona.id,
        { name: "Fiona Kerr", email: "Fiona.Kerr@teamtest.example" },
        1,
        now,
      ),
    ).toEqual({ kind: "saved" });
    const [f] = await db()
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.id, fiona.id));
    expect(f).toMatchObject({
      name: "Fiona Kerr",
      email: "fiona.kerr@teamtest.example",
      version: 2,
    });
    expect(
      await db()
        .select()
        .from(adminSessions)
        .where(eq(adminSessions.memberId, fiona.id)),
    ).toHaveLength(1);
  });

  it("Sign out a device: that session ends; a second time it is gone", async () => {
    const linda = await member("Linda Test", "owner");
    const key = await session(linda.id, "Chrome on macOS");
    const by = { id: linda.id, name: "Linda Test" };
    expect(await signOutDevice(db(), by, key, now)).toBe("done");
    expect(await signOutDevice(db(), by, key, now)).toBe("gone");
    await db()
      .delete(adminLog)
      .where(like(adminLog.what, "Signed out Linda Test%"));
  });
});
