import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { MessageScreen } from "@/components/admin/enquiries/complaint-screens";
import { connect, databaseUrl } from "@/db/client";
import { contactMessage } from "@/db/complaints-admin-repo";
import { requireMember } from "@/lib/admin/session";
import { londonDate } from "@/lib/london-time";

export const metadata: Metadata = { title: "Website message" };
export const instant = false;

// A website message (§7.4, §8.3) — read-only, Owner only; the Website message alert links here. Kept 30 days.
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  await requireMember("owner");
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id) || !databaseUrl()) notFound();
  const { db, close } = connect();
  try {
    const row = await contactMessage(db, Number(id));
    if (!row) notFound();
    return <MessageScreen row={row} today={londonDate(new Date())} />;
  } finally {
    await close();
  }
}
