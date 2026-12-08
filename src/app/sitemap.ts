import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getVisibleSlugs } from "@/db/home-repo";
import { INDEXED_PAGES } from "@/lib/seo";
import { SITE_URL } from "./layout";

// The sitemap (§10.12): the public pages with Index = yes, then every visible cake. Read on each request from the
// cake list Linda's saves refresh, so a hidden or deleted cake leaves it at once.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const cakes = await getVisibleSlugs();
  return [
    ...INDEXED_PAGES.map((path) => ({
      url: `${SITE_URL}${path === "/" ? "" : path}`,
    })),
    ...cakes.map((slug) => ({ url: `${SITE_URL}/cakes/${slug}` })),
  ];
}
