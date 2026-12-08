// Structured data for search engines (§10.12, Proposal): Product on cake pages, LocalBusiness (a Bakery) on Home.
// Every business fact comes from Settings (CLAUDE.md rule 11); every price from the cake's sizes, in pounds.
import type { CakePageData } from "./cake-page";
import type { Settings } from "./settings";
import { DEFAULT_SHARE_IMAGE } from "./seo";

const absolute = (base: string, path: string) => new URL(path, base).toString();
const pounds = (pence: number) => (pence / 100).toFixed(2);

/** The cake's link-preview picture: its first photo (the card photo, §10.12), else the hero. */
export function cakeShareImage(cake: CakePageData) {
  const photo = cake.media.find((m) => m.kind === "photo");
  return photo ? { url: photo.src, alt: photo.alt } : DEFAULT_SHARE_IMAGE;
}

/** schema.org Product for a cake page: name, what it is, its picture and the price range of its sizes. */
export function productData(cake: CakePageData, base: string) {
  const prices = cake.sizes.map((s) => s.pricePence);
  const url = absolute(base, `/cakes/${cake.slug}`);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: cake.name,
    description: cake.whatItIs,
    image: absolute(base, cakeShareImage(cake).url),
    url,
    ...(prices.length
      ? {
          offers: {
            "@type": "AggregateOffer",
            priceCurrency: "GBP",
            lowPrice: pounds(Math.min(...prices)),
            highPrice: pounds(Math.max(...prices)),
            offerCount: prices.length,
            url,
          },
        }
      : {}),
  };
}

/** schema.org Bakery (a LocalBusiness) for Home, from the business facts in Settings (§11.1). */
export function bakeryData(s: Settings, base: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Bakery",
    name: s.tradingName,
    url: absolute(base, "/"),
    image: absolute(base, DEFAULT_SHARE_IMAGE.url),
    telephone: s.phone,
    email: s.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: s.addressLine,
      addressLocality: s.town,
      postalCode: s.postcode,
      addressCountry: "GB",
    },
    areaServed: s.deliveryArea,
    sameAs: [s.instagram.url, s.facebook.url].filter(Boolean),
  };
}

/** The data as the text of a `<script type="application/ld+json">`: `<` escaped, so no text can close the tag. */
export const ldJson = (data: object) =>
  JSON.stringify(data).replace(/</g, "\\u003c");
