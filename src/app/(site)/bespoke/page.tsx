import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { pageMeta } from "@/lib/seo";
import { BespokePage } from "@/components/bespoke/bespoke-page";
import { InspiredPicture } from "@/components/bespoke/bespoke-form";
import { connect, databaseUrl } from "@/db/client";
import { inspiredPhoto } from "@/db/enquiry-repo";
import { blobMode } from "@/lib/storage";
import { getSiteSettings } from "@/db/site-settings";
import { londonDate } from "@/lib/london-time";
import { sendEnquiry } from "./actions";
import { ByWidth, NewBespoke } from "@/components/bespoke-flow/by-width";

export const metadata: Metadata = pageMeta({
  path: "/bespoke",
  title: "Bespoke enquiry",
  description:
    "Tell Linda about the cake you have in mind — most of it is tap-and-go, and she replies within 24 hours.",
});

/** Today in London, kept for a few minutes (the form corrects it in the browser, bespoke-form.tsx). */
async function londonToday() {
  "use cache";
  cacheLife("minutes");
  return londonDate(new Date());
}

/** The gallery photo the enquiry came from (`?inspired=<id>`), read per visit. */
async function Inspired({
  searchParams,
}: {
  searchParams: Promise<{ inspired?: string }>;
}) {
  const id = Number((await searchParams).inspired);
  if (!id || !databaseUrl()) return null;
  const { db, close } = connect();
  try {
    const p = await inspiredPhoto(db, id);
    return p ? (
      <InspiredPicture
        photo={{ id: p.id, caption: p.caption, src: p.imagePath }}
      />
    ) : null;
  } finally {
    await close();
  }
}

// The bespoke enquiry (§7.1). Prerendered, so it opens at once like the other pages (Bohoka 2026-12-14: no wait
// between the press and the page); only the “Inspired by” card is read per visit.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ inspired?: string }>;
}) {
  const settings = await getSiteSettings();
  // From 1120 px the new flow (Bohoka 2026-12-17, answer 3A); below it the form, till the flow's phone design comes.
  const form = (
    <BespokePage
      settings={settings}
      today={await londonToday()}
      inspired={
        <Suspense fallback={null}>
          <Inspired searchParams={searchParams} />
        </Suspense>
      }
      direct={blobMode()}
      action={sendEnquiry}
    />
  );
  return <ByWidth flow={<NewBespoke settings={settings} />} form={form} />;
}
