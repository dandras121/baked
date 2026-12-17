import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { getSiteSettings } from "@/db/site-settings";
import { ByWidth, NewBespoke } from "@/components/bespoke-flow/by-width";

export const metadata: Metadata = pageMeta({
  path: "/bespoke",
  title: "Bespoke enquiry",
  description:
    "Tell Linda about the cake you have in mind — most of it is tap-and-go, and she replies within 24 hours.",
});

// The bespoke enquiry (§7.1), the new flow on every screen. Prerendered, so it opens at once like the other pages
// (Bohoka 2026-12-14: no wait between the press and the page); a gallery photo's ?inspired= is read by the flow.
export default async function Page() {
  const settings = await getSiteSettings();
  return <ByWidth flow={<NewBespoke settings={settings} />} />;
}
