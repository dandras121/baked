import type { Metadata } from "next";
import { AboutPage, aboutFirstSentence } from "@/components/about/about-page";
import { pageMeta } from "@/lib/seo";
import { getPagePhotos } from "@/db/page-photo-repo";
import { getSiteSettings } from "@/db/site-settings";

// About Linda (§4.3). Its description is its first sentence (§10.12); the trading name comes from Settings.
export async function generateMetadata(): Promise<Metadata> {
  const s = await getSiteSettings();
  return pageMeta({
    path: "/about",
    title: "About Linda",
    ...(s ? { description: aboutFirstSentence(s.tradingName) } : {}),
  });
}

export default async function Page() {
  const [s, photos] = await Promise.all([getSiteSettings(), getPagePhotos()]);
  return <AboutPage tradingName={s?.tradingName ?? null} photos={photos} />;
}
