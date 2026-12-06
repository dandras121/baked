import { deleteLine } from "@/db/delete-customer-repo";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ComplaintScreen } from "@/components/admin/enquiries/complaint-screens";
import { connect, databaseUrl } from "@/db/client";
import { complaintDetail } from "@/db/complaints-admin-repo";
import { requireMember } from "@/lib/admin/session";
import { londonDate } from "@/lib/london-time";
import { pictureLink } from "@/lib/uploads/sign";

export const metadata: Metadata = { title: "Complaint" };
export const instant = false;

// A complaint (§7.5, §9.10; 1801:13365) — read-only, Owner only; the Complaint alert links here.
export default async function Page({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  await connection();
  await requireMember("owner");
  const { reference } = await params;
  if (!/^BBL-[\w-]{4,40}$/.test(reference) || !databaseUrl()) notFound();
  const now = new Date();
  const { db, close } = connect();
  try {
    const d = await complaintDetail(db, reference);
    if (!d) notFound();
    // The pictures (§10.10): signed links for an hour, admin only.
    const pictures = d.pictures.map((p) => ({
      ...p,
      thumb: pictureLink(p.id, "thumb", now.getTime(), 60 * 60 * 1000),
      file: pictureLink(p.id, "file", now.getTime(), 60 * 60 * 1000),
    }));
    const deleteBlocked = await deleteLine(db, { complaint: reference });
    return (
      <ComplaintScreen
        deleteBlocked={deleteBlocked ?? null}
        row={d.row}
        order={d.order}
        pictures={pictures}
        today={londonDate(now)}
      />
    );
  } finally {
    await close();
  }
}
