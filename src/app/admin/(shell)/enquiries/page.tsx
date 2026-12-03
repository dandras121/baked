import type { Metadata } from "next";
import { connection } from "next/server";
import { EnquiriesScreen } from "@/components/admin/enquiries/enquiries-screen";
import { connect, databaseUrl } from "@/db/client";
import { complaintCount } from "@/db/complaints-admin-repo";
import { listEnquiries } from "@/db/enquiries-admin-repo";
import { readEnquiryFilter, waitingLine } from "@/lib/admin/enquiries";
import { readShown } from "@/lib/admin/orders";
import { requireMember } from "@/lib/admin/session";
import { londonDate } from "@/lib/london-time";

export const metadata: Metadata = { title: "Enquiries" };
export const instant = false;

// Enquiries (§9.10; 936:8383, phone 1251:9371) — Owner only. Filter and how many are shown live in the URL (§9.1).
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; shown?: string }>;
}) {
  await connection();
  await requireMember("owner");
  const sp = await searchParams;
  const filter = readEnquiryFilter(sp.filter);
  const shown = readShown(sp.shown);
  const now = new Date();
  if (!databaseUrl()) return null;
  const { db, close } = connect();
  try {
    const [list, complaints] = await Promise.all([
      listEnquiries(db, { filter, shown }),
      complaintCount(db),
    ]);
    return (
      <EnquiriesScreen
        waiting={waitingLine(list.waiting, list.oldest, now)}
        filter={filter}
        shown={shown}
        rows={list.rows}
        total={list.total}
        spam={list.spam}
        complaints={complaints}
        now={now}
        today={londonDate(now)}
      />
    );
  } finally {
    await close();
  }
}
