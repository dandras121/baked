import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { OrderDetailScreen } from "@/components/admin/order/order-detail-screen";
import { enquiryForOrder } from "@/db/enquiries-admin-repo";
import { connect, databaseUrl } from "@/db/client";
import { redeliveryLinkDue } from "@/db/admin-pay-link-repo";
import { deleteState } from "@/db/delete-customer-repo";
import { handToGiveBack } from "@/db/hand-money-repo";
import { DELETE_WORDS, isDeletedCustomer } from "@/lib/admin/delete-customer";
import { adminCancelQuote } from "@/db/admin-cancel-repo";
import { waitingChange } from "@/db/admin-change-repo";
import { isClosed } from "@/db/delivery-repo";
import { orderDetail } from "@/db/order-detail-repo";
import { readSettings } from "@/db/settings-repo";
import { orderPictures } from "@/db/upload-repo";
import { pictureLink } from "@/lib/uploads/sign";
import { requireMember } from "@/lib/admin/session";
import { addDays, londonDate } from "@/lib/london-time";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ number: string }>;
}): Promise<Metadata> {
  return { title: decodeURIComponent((await params).number) };
}

// Order detail (§9.5; 936:8285, phone 948:8816). “‹ Back to …” names the screen it was opened from (§9.1).
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ number: string }>;
  searchParams: Promise<{ from?: string; saved?: string; pay?: string }>;
}) {
  await connection();
  const { member } = await requireMember();
  const number = decodeURIComponent((await params).number);
  const { from, saved, pay } = await searchParams;
  if (!databaseUrl()) return null;
  const today = londonDate(new Date());
  const { db, close } = connect();
  try {
    const [d, settings, closedTomorrow] = await Promise.all([
      orderDetail(db, number),
      readSettings(db),
      isClosed(db, addDays(today, 1)),
    ]);
    if (!d) notFound();
    // Sketches and photos (§9.6): signed links for an hour, admin only (§10.10).
    const [waiting, enquiry] = await Promise.all([
      waitingChange(db, d.order.id),
      // Turned from an enquiry (§9.6 “links back”): the Owner sees the link.
      member.role === "owner" ? enquiryForOrder(db, d.order.id) : null,
    ]);
    const sketches = (await orderPictures(db, d.order.id)).map((p) => ({
      id: p.id,
      name: p.name,
      thumb: pictureLink(p.id, "thumb", Date.now(), 60 * 60 * 1000),
      file: pictureLink(p.id, "file", Date.now(), 60 * 60 * 1000),
    }));
    const owner = member.role === "owner";
    const [handBackPence, redeliveryDue] = owner
      ? await Promise.all([
          handToGiveBack(db, d.order),
          pay === "redelivery" ? redeliveryLinkDue(db, d.order) : null,
        ])
      : [0, null];
    // Delete this customer (§9.17): why it is not offered yet; nothing for a customer already deleted.
    const deletion =
      owner && !isDeletedCustomer(d.order)
        ? await deleteState(db, { order: d.order.number })
        : null;
    const cancelQuote =
      owner && d.order.status === "confirmed"
        ? await adminCancelQuote(db, d.order, today)
        : null;
    return (
      <OrderDetailScreen
        d={d}
        owner={owner}
        cancelQuote={cancelQuote}
        saved={saved === "1"}
        payAtStart={
          pay === "1" ? "link" : pay === "redelivery" ? "redelivery" : null
        }
        redeliveryDue={redeliveryDue && { feePence: redeliveryDue.feePence }}
        handBackPence={handBackPence}
        deleteBlocked={
          deletion
            ? deletion.blocked && DELETE_WORDS.blocked(deletion.blocked)
            : undefined
        }
        sketches={sketches}
        enquiry={enquiry}
        waiting={
          waiting && {
            pence: waiting.change.moneyPence,
            sentOn: waiting.link ? String(waiting.link.sentOn) : null,
          }
        }
        today={today}
        back={
          from === "today"
            ? { href: "/admin/today", label: "Back to today" }
            : from === "money"
              ? { href: "/admin/money", label: "Back to money" }
              : { href: "/admin/orders", label: "Back to orders" }
        }
        feePence={settings.secondAttemptFeePence}
        closedTomorrow={closedTomorrow}
        stripeLive={(process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_live")}
        kitchen={settings.addressLine}
      />
    );
  } finally {
    await close();
  }
}
