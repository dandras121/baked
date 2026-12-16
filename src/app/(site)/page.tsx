import type { Metadata } from "next";
import { Suspense } from "react";
import { pageMeta } from "@/lib/seo";
import { bakeryData, ldJson } from "@/lib/structured-data";
import { SITE_URL } from "@/app/layout";
import { Hero } from "@/components/home/hero";
import {
  LocalHomeBaked,
  SocialBand,
  WeGotYou,
} from "@/components/home/home-sections";
import styles from "@/components/home/home-sections.module.css";
import { CakeRowInBand, RecipesHeading } from "@/components/home/home-band";
import { Reviews } from "@/components/home/reviews";
import { SpecialIdea } from "@/components/home/special-idea";
import { getHomeCakes, getHomeSquares } from "@/db/home-repo";
import { getSiteSettings } from "@/db/site-settings";
import { heroPlaceholdersEnabled, wantsLiveHero } from "@/lib/hero";

// Home: the default title “Baked by Linda — Celebration cakes in West Lothian”; the description is
// the footer tagline (§10.12), with the delivery area from Settings.
export async function generateMetadata(): Promise<Metadata> {
  const s = await getSiteSettings();
  return pageMeta({
    path: "/",
    title: null,
    ...(s
      ? {
          description: `Bespoke celebration cakes, made by hand in West Lothian and delivered across ${s.deliveryArea}.`,
        }
      : {}),
  });
}

/** Previews: the placeholder slides unless `?hero=live` asks for the live view (decided for 2.1). */
async function PreviewHero({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <Hero placeholders={!wantsLiveHero(await searchParams)} />;
}

export default async function Home({ searchParams }: PageProps<"/">) {
  const [settings, cakes, gallery] = await Promise.all([
    getSiteSettings(),
    getHomeCakes(),
    getHomeSquares(),
  ]);
  return (
    <div className={styles.home} data-wide="column">
      {settings && (
        // LocalBusiness for search engines (§10.12), from Settings.
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: ldJson(bakeryData(settings, SITE_URL)),
          }}
        />
      )}
      {heroPlaceholdersEnabled() ? (
        <Suspense fallback={<Hero placeholders={false} />}>
          <PreviewHero searchParams={searchParams} />
        </Suspense>
      ) : (
        <Hero placeholders={false} />
      )}
      <WeGotYou />
      {/* With no visible design the whole cake block is not rendered (§4.1). */}
      {cakes.length > 0 && <RecipesHeading />}
      {settings && (
        <LocalHomeBaked
          town={settings.town}
          cakeRow={
            cakes.length > 0 ? <CakeRowInBand cakes={cakes} /> : undefined
          }
        />
      )}
      <SpecialIdea
        squares={gallery.squares}
        galleryLink={gallery.galleryLink}
      />
      <Reviews />
      {settings && (
        <SocialBand
          instagram={settings.instagram}
          facebook={settings.facebook}
        />
      )}
    </div>
  );
}
