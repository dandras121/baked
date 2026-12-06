import { deleteLine } from "@/db/delete-customer-repo";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { EnquiryDetailScreen } from "@/components/admin/enquiries/enquiry-detail-screen";
import { dayInfo } from "@/db/add-order-repo";
import { connect, databaseUrl } from "@/db/client";
import { enquiryDetail } from "@/db/enquiries-admin-repo";
import { requireMember } from "@/lib/admin/session";
import { londonDate } from "@/lib/london-time";
import { pictureLink } from "@/lib/uploads/sign";

export const metadata: Metadata = { title: "Enquiry" };
export const instant = false;

// Enquiry detail (§9.10; 936:8459, phone 1253:9642) — Owner only. Opening it changes nothing.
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
  const today = londonDate(now);
  const { db, close } = connect();
  try {
    const d = await enquiryDetail(db, reference);
    if (!d) notFound();
    const date = (d.row.answers as { date?: string }).date;
    const day =
      date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today
        ? await dayInfo(db, date, now)
        : null;
    // The pictures (§10.10): signed links for an hour, admin only.
    const pictures = d.pictures.map((p) => ({
      ...p,
      thumb: pictureLink(p.id, "thumb", now.getTime(), 60 * 60 * 1000),
      file: pictureLink(p.id, "file", now.getTime(), 60 * 60 * 1000),
    }));
    const deleteBlocked = d.row.email
      ? await deleteLine(db, { enquiry: reference })
      : null;
    return (
      <EnquiryDetailScreen
        deleteBlocked={deleteBlocked ?? null}
        row={d.row}
        pictures={pictures}
        inspired={d.inspired}
        orderedBefore={d.orderedBefore.filter((n) => n !== d.order)}
        order={d.order}
        thatDay={day && { booked: day.day, cap: day.dailyCap }}
        now={now}
        today={today}
      />
    );
  } finally {
    await close();
  }
}
