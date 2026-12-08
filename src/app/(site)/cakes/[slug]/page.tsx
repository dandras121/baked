import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CakePage } from "@/components/cake-page/cake-page";
import { FreshOnVisit } from "@/components/ui/fresh-on-visit";
import { getCakePage } from "@/db/cake-page-repo";
import { getVisibleSlugs } from "@/db/home-repo";
import { getSiteSettings } from "@/db/site-settings";
import { SITE_URL } from "@/app/layout";
import { pageMeta } from "@/lib/seo";
import { cakeShareImage, ldJson, productData } from "@/lib/structured-data";

// The cake page (§5.1). Hidden and deleted cakes are 404 (§11.3).

// The page waits for its (cached) cake: when Settings or a cake change, Next renders the /cakes/[slug] template
// again without a slug, and a page that reads `params` must then be allowed to block (else it answers 500).
export const instant = false;

// Unknown and hidden slugs never reach this page: src/proxy.ts answers them with a real 404.
export async function generateStaticParams() {
  const slugs = await getVisibleSlugs();
  // Next needs at least one entry with cache components; an unknown slug then renders as 404.
  return (slugs.length ? slugs : ["the-lothian"]).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const cake = await getCakePage((await params).slug);
  return cake
    ? pageMeta({
        path: `/cakes/${cake.slug}`,
        title: cake.name,
        description: cake.whatItIs,
        image: cakeShareImage(cake),
      })
    : {};
}

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [cake, settings] = await Promise.all([
    getCakePage((await params).slug),
    getSiteSettings(),
  ]);
  if (!cake) notFound();
  return (
    <FreshOnVisit>
      {/* Product for search engines (§10.12): the price range of the sizes. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: ldJson(productData(cake, SITE_URL)),
        }}
      />
      <CakePage cake={cake} kitchen={settings?.kitchenHandles ?? []} />
    </FreshOnVisit>
  );
}
