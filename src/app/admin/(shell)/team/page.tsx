import type { Metadata } from "next";
import { connection } from "next/server";
import { TeamScreen } from "@/components/admin/team/team-screen";
import { connect, databaseUrl } from "@/db/client";
import { teamView } from "@/db/team-admin-repo";
import { requireMember } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Team" };
export const instant = false;

// Team and access (§9.15; 944:8721, phone 1251:10026) — Owner only.
export default async function Page() {
  await connection();
  const me = await requireMember("owner");
  if (!databaseUrl()) return null;
  const { db, close } = connect();
  try {
    const view = await teamView(db, {
      memberId: me.member.id,
      sessionKey: me.session.idHash,
    });
    return <TeamScreen initial={view} />;
  } finally {
    await close();
  }
}
