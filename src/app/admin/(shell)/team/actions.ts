"use server";

import { connect } from "@/db/client";
import {
  changeRole,
  editMember,
  removeMember,
  signOutDevice,
  teamView,
  type TeamOutcome,
  type TeamView,
} from "@/db/team-admin-repo";
import type { MemberInput, Role } from "@/lib/admin/team";
import { currentMember } from "@/lib/admin/session";

export type TeamResult =
  | (TeamOutcome & { view: TeamView })
  | { kind: "signed-out" | "failed" };

/** Every Team save (§9.15): the Owner only; the screen comes back fresh with the outcome. */
async function run(
  act: (
    db: ReturnType<typeof connect>["db"],
    by: { id: number; name: string },
  ) => Promise<TeamOutcome>,
): Promise<TeamResult> {
  const { signedIn } = await currentMember();
  if (!signedIn || signedIn.member.role !== "owner")
    return { kind: "signed-out" };
  const { db, close } = connect();
  try {
    const outcome = await act(db, {
      id: signedIn.member.id,
      name: signedIn.member.name,
    });
    const view = await teamView(db, {
      memberId: signedIn.member.id,
      sessionKey: signedIn.session.idHash,
    });
    return { ...outcome, view };
  } catch (e) {
    console.error("team", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

export async function changeRoleAction(
  id: number,
  role: Role,
  version: number,
): Promise<TeamResult> {
  if (role !== "owner" && role !== "helper") return { kind: "failed" };
  return run((db, by) =>
    changeRole(db, by, Number(id), role, Number(version)),
  );
}

export async function removeMemberAction(id: number): Promise<TeamResult> {
  return run((db, by) => removeMember(db, by, Number(id)));
}

export async function editMemberAction(
  id: number,
  input: MemberInput,
  version: number,
): Promise<TeamResult> {
  return run((db, by) =>
    editMember(
      db,
      by,
      Number(id),
      { name: String(input?.name ?? ""), email: String(input?.email ?? "") },
      Number(version),
    ),
  );
}

/** Sign out another device (your own goes through the sidebar's sign-out post, so the cookie goes too). */
export async function signOutDeviceAction(key: string): Promise<TeamResult> {
  return run(async (db, by) =>
    (await signOutDevice(db, by, String(key))) === "done"
      ? { kind: "saved" }
      : { kind: "gone" },
  );
}
