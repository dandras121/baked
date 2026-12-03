import type { Metadata } from "next";
import { connection } from "next/server";
import { ComplaintsScreen } from "@/components/admin/enquiries/complaint-screens";
import { connect, databaseUrl } from "@/db/client";
import { listComplaints } from "@/db/complaints-admin-repo";
import { readShown } from "@/lib/admin/orders";
import { requireMember } from "@/lib/admin/session";
import { londonDate } from "@/lib/london-time";

export const metadata: Metadata = { title: "Complaints" };
export const instant = false;

// Complaints (§9.10; 1801:13318) — Owner only: every complaint, newest first.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ shown?: string }>;
}) {
  await connection();
  await requireMember("owner");
  const shown = readShown((await searchParams).shown);
  if (!databaseUrl()) return null;
  const { db, close } = connect();
  try {
    const list = await listComplaints(db, shown);
    return (
      <ComplaintsScreen
        rows={list.rows}
        total={list.total}
        shown={shown}
        today={londonDate(new Date())}
      />
    );
  } finally {
    await close();
  }
}
