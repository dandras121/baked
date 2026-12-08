import { describe, expect, it } from "vitest";
import type { CakePageData } from "./cake-page";
import { DEFAULT_SHARE_IMAGE, pageMeta } from "./seo";
import { INITIAL_SETTINGS } from "./settings";
import {
  bakeryData,
  cakeShareImage,
  ldJson,
  productData,
} from "./structured-data";

const base = "https://bakedbylinda.co.uk";
const cake = (media: CakePageData["media"]) =>
  ({
    slug: "the-lothian",
    name: "The Lothian",
    whatItIs: "Vanilla sponge with raspberry conserve.",
    media,
    sizes: [
      { id: 1, serves: 24, tiers: 2, pricePence: 18500 },
      { id: 2, serves: 50, tiers: 3, pricePence: 30500 },
      { id: 3, serves: 12, tiers: 1, pricePence: 9550 },
    ],
  }) as unknown as CakePageData;

describe("structured data and link previews (§10.12)", () => {
  it("a cake's Product: the price range of its sizes in pounds, its first photo, its own address", () => {
    const p = productData(
      cake([
        { kind: "video", src: "/v.mp4", poster: null, alt: "v" },
        {
          kind: "photo",
          src: "/media/a.jpg",
          alt: "The Lothian",
          focalX: 50,
          focalY: 50,
        },
      ]),
      base,
    );
    expect(p).toMatchObject({
      "@type": "Product",
      image: `${base}/media/a.jpg`,
      url: `${base}/cakes/the-lothian`,
      offers: {
        lowPrice: "95.50",
        highPrice: "305.00",
        offerCount: 3,
        priceCurrency: "GBP",
      },
    });
  });

  it("a cake without a photo shares the hero photo", () => {
    expect(cakeShareImage(cake([]))).toBe(DEFAULT_SHARE_IMAGE);
  });

  it("Home's Bakery: every fact from Settings", () => {
    const s = {
      ...INITIAL_SETTINGS,
      phone: "+44 7000 000000",
      town: "Broxburn",
    };
    expect(bakeryData(s, base)).toMatchObject({
      "@type": "Bakery",
      name: s.tradingName,
      telephone: "+44 7000 000000",
      address: { addressLocality: "Broxburn", postalCode: s.postcode },
    });
  });

  it("no text can close the script tag", () => {
    expect(ldJson({ name: "</script><b>" })).not.toContain("</script>");
    expect(JSON.parse(ldJson({ name: "</script>" }))).toEqual({
      name: "</script>",
    });
  });

  it("a page's metadata: canonical, Open Graph and the large card with the same title", () => {
    const m = pageMeta({ path: "/faq", title: "FAQ", description: "Answers." });
    expect(m.alternates).toEqual({ canonical: "/faq" });
    expect(m.openGraph).toMatchObject({
      url: "/faq",
      title: "FAQ — Baked by Linda",
      description: "Answers.",
      images: [DEFAULT_SHARE_IMAGE],
    });
    expect(m.twitter).toMatchObject({
      card: "summary_large_image",
      title: "FAQ — Baked by Linda",
    });
    // Home keeps its own full title.
    expect(pageMeta({ path: "/", title: null }).title).toBeUndefined();
  });
});
