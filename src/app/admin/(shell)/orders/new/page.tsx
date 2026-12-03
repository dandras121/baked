import type { Metadata } from "next";
import { connection } from "next/server";
import { AddOrderForm } from "@/components/admin/add-order/add-order-form";
import { connect, databaseUrl } from "@/db/client";
import { enquiryDetail } from "@/db/enquiries-admin-repo";
import { readSettings } from "@/db/settings-repo";
import { orderFromEnquiry } from "@/lib/admin/enquiries";
import { requireMember } from "@/lib/admin/session";
import type { EnquiryAnswers } from "@/lib/bespoke";
import { londonDate } from "@/lib/london-time";
import { blobMode } from "@/lib/storage";
import { pictureLink } from "@/lib/uploads/sign";

export const metadata: Metadata = { title: "Add an order" };
export const instant = false;

// Add an order (§9.6; 1607:10612, phone 1607:10782): Owner only. `?from={reference}`: Turn into an order (§7.3).
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  await connection();
  await requireMember("owner");
  if (!databaseUrl()) return null;
  const { from: ref } = await searchParams;
  const { db, close } = connect();
  try {
    const s = await readSettings(db);
    const d =
      ref && /^BBL-[\w-]{4,40}$/.test(ref)
        ? await enquiryDetail(db, ref)
        : null;
    // Only a New or Replied enquiry can become an order; anything else opens the empty form.
    const now = Date.now();
    const from =
      d && (d.row.status === "new" || d.row.status === "replied")
        ? {
            reference: d.row.reference,
            initial: orderFromEnquiry({
              name: d.row.name,
              email: d.row.email,
              phone: d.row.phone,
              answers: d.row.answers as Partial<EnquiryAnswers>,
            }),
            pictures: d.pictures.map((p) => ({
              ...p,
              thumb: pictureLink(p.id, "thumb", now, 60 * 60 * 1000),
            })),
          }
        : undefined;
    return (
      // A fresh form on every visit (an earlier visit's typing must not come back).
      <AddOrderForm
        key={Date.now()}
        today={londonDate(new Date())}
        districts={s.postcodeDistricts}
        direct={blobMode()}
        from={from}
      />
    );
  } finally {
    await close();
  }
}
