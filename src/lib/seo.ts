// Which addresses search engines may index (SITE-FLOWS §2 “Index” column, §10.5, §10.12).
import type { Metadata } from "next";

/** Public pages with Index = yes (§2). Cake pages join when the catalogue exists (slice 3.x). */
export const INDEXED_PAGES = [
  "/",
  "/cakes",
  "/bespoke",
  "/gallery",
  "/about",
  "/faq",
  "/contact",
  "/find-my-order",
  "/complaints",
  "/terms",
  "/privacy",
  "/cookies",
  "/delivery-and-collection",
  "/cancellations",
  "/accessibility",
  "/allergens",
] as const;

/** Index = no (§2): never indexed, never in the sitemap. */
export const NOINDEX_PATHS = [
  "/order/:path*",
  "/bespoke/sent",
  "/contact/sent",
  "/complaints/sent",
  "/my-order/:path*",
  "/pay/:path*",
  "/delivery/:path*",
  "/unsubscribe/:path*",
  "/my-enquiry/:path*",
  "/admin/:path*",
  "/admin",
  "/dev/:path*",
  "/dev",
] as const;

/** Token pages: noindex and no referrer (§10.5, CLAUDE.md rule 10). */
export const TOKEN_PATHS = [
  "/admin/join/:path*",
  "/my-order/:path*",
  "/pay/:path*",
  "/delivery/:path*",
  "/unsubscribe/:path*",
  "/my-enquiry/:path*",
] as const;

/** The site's name in titles and link previews (§10.12 title rule). */
export const SITE_NAME = "Baked by Linda";

/** Home's title (§10.12, Decided): also the default when a page sets none. */
export const HOME_TITLE = "Baked by Linda — Celebration cakes in West Lothian";

/** The default link-preview picture (§10.12 Open Graph): the designed hero photo, 1200 × 630. */
export const DEFAULT_SHARE_IMAGE = {
  url: "/og/default.jpg",
  width: 1200,
  height: 630,
  alt: "Three of Linda’s celebration cakes on a marble table against a pink wall",
};

type ShareImage = { url: string; width?: number; height?: number; alt: string };

/**
 * A public page's metadata (§10.12): its title and description, its canonical address (a query string never makes
 * another page) and its link preview — Open Graph and the large Twitter / X card — with the hero photo unless the page
 * names its own picture. `title` null = Home (the full default title).
 */
export function pageMeta(p: {
  path: string;
  title: string | null;
  description?: string;
  image?: ShareImage;
}): Metadata {
  const shareTitle =
    p.title === null ? HOME_TITLE : `${p.title} — ${SITE_NAME}`;
  const images = [p.image ?? DEFAULT_SHARE_IMAGE];
  return {
    ...(p.title === null ? {} : { title: p.title }),
    ...(p.description ? { description: p.description } : {}),
    alternates: { canonical: p.path },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "en_GB",
      url: p.path,
      title: shareTitle,
      ...(p.description ? { description: p.description } : {}),
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      ...(p.description ? { description: p.description } : {}),
      images,
    },
  };
}
