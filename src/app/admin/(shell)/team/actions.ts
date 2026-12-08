"use server";

import { logError } from "@/lib/log";
import { headers } from "next/headers";
import { after } from "next/server";
import { SITE_URL } from "@/app/layout";
import { connect } from "@/db/client";
import { processMail } from "@/db/mail-repo";
import {
  changeRole,
  editMember,
  removeMember,
  signOutDevice,
  teamView,
  type TeamOutcome,
  type TeamView,
} from "@/db/team-admin-repo";
import {
  invite,
  resendInvite,
  withdrawInvite,
  type InviteOutcome,
} from "@/db/team-invite-repo";
import type { InviteInput, MemberInput, Role } from "@/lib/admin/team";
import { currentMember } from "@/lib/admin/session";
import { mailTransport } from "@/lib/mail/transport";

export type TeamResult =
  | ((TeamOutcome | InviteOutcome) & { view: TeamView })
  | { kind: "signed-out" | "failed" };

/** Every Team save (§9.15): the Owner only; the screen comes back fresh with the outcome. */
async function run(
  act: (
    db: ReturnType<typeof connect>["db"],
    by: { id: number; name: string },
  ) => Promise<TeamOutcome | InviteOutcome>,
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
    logError("team", e);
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
  return run((db, by) => changeRole(db, by, Number(id), role, Number(version)));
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

/**
 * The address the invite link points to: the live site's, or on a preview the address it was opened at (a preview's
 * own deployment address can be closed to visitors).
 */
async function origin() {
  if (process.env.SITE_URL) return SITE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return SITE_URL;
  const proto =
    h.get("x-forwarded-proto") ??
    (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** The invite e-mail goes right after the answer, so it is in the inbox while Linda is still on the screen. */
function sendNow(site: string) {
  after(async () => {
    const { db, close } = connect();
    try {
      await processMail(db, mailTransport(), site);
    } catch (e) {
      logError("team invite mail", e);
    } finally {
      await close();
    }
  });
}

/** Invite someone (§9.15). */
export async function inviteAction(input: InviteInput): Promise<TeamResult> {
  const site = await origin();
  const r = await run((db, by) =>
    invite(
      db,
      by,
      {
        name: String(input?.name ?? ""),
        email: String(input?.email ?? ""),
        role: String(input?.role ?? ""),
      },
      site,
    ),
  );
  if (r.kind === "sent") sendNow(site);
  return r;
}

/** Resend (§9.15): a new link; the earlier one stops working. */
export async function resendInviteAction(id: number): Promise<TeamResult> {
  const site = await origin();
  const r = await run((db, by) => resendInvite(db, by, Number(id), site));
  if (r.kind === "sent") sendNow(site);
  return r;
}

/** Withdraw (§9.15). */
export async function withdrawInviteAction(id: number): Promise<TeamResult> {
  const site = await origin();
  return run(async (db, by) =>
    (await withdrawInvite(db, by, Number(id), site)) === "done"
      ? { kind: "saved" }
      : { kind: "gone" },
  );
}
