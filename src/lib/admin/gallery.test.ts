import { describe, expect, it } from "vitest";
import {
  checkEditPhoto,
  galleryHeader,
  homeLine,
  occasionWords,
  starOutcome,
  type AdminGalleryPhoto,
} from "./gallery";

const photo = (
  id: number,
  o: Partial<AdminGalleryPhoto> = {},
): AdminGalleryPhoto => ({
  id,
  caption: `Photo ${id}`,
  altText: "",
  imagePath: null,
  occasion: null,
  showing: true,
  position: id,
  homeOrder: null,
  focalX: 0.5,
  focalY: 0.5,
  ...o,
});

describe("§9.18 the admin Gallery", () => {
  it("the header counts photos, showing ones and Home picks", () => {
    expect(
      galleryHeader([
        photo(1, { homeOrder: 1 }),
        photo(2, { showing: false }),
        photo(3),
      ]),
    ).toBe("3 photos · 2 showing · 1 on Home");
    expect(galleryHeader([photo(1)])).toBe("1 photo · 1 showing · 0 on Home");
  });

  it("the star: off when on; added up to four; a fifth or a hidden photo changes nothing", () => {
    const four = [1, 2, 3, 4].map((i) => photo(i, { homeOrder: i }));
    expect(starOutcome(four[0], four)).toBe("removed");
    expect(starOutcome(photo(5), [...four, photo(5)])).toBe("full");
    expect(starOutcome(photo(5), [...four.slice(1), photo(5)])).toBe("added");
    expect(
      starOutcome(photo(6, { showing: false }), [photo(6, { showing: false })]),
    ).toBe("hidden");
  });

  it("occasion words", () => {
    expect(occasionWords("kids")).toBe("Kids’ parties");
    expect(occasionWords(null)).toBe("No occasion");
  });
});

describe("§9.18 Edit photo · Save", () => {
  const f = {
    caption: " Digger  birthday · 2025 ",
    occasion: "kids",
    alt: "",
    showing: true,
    onHome: true,
    focalX: 0.3,
    focalY: 1.4,
  };
  it("tidies the caption, keeps the focal point between 0 and 1", () => {
    expect(checkEditPhoto(f)).toEqual({
      ok: true,
      value: { ...f, caption: "Digger birthday · 2025", focalY: 1 },
    });
    expect(
      checkEditPhoto({ ...f, occasion: "nonsense" }).value?.occasion,
    ).toBeNull();
  });
  it("a caption is required; Show on Home needs Showing; the description up to 160", () => {
    expect(
      checkEditPhoto({
        ...f,
        caption: " ",
        showing: false,
        alt: "x".repeat(161),
      }).errors,
    ).toEqual({
      caption:
        "Give it a caption — up to 80 characters. It shows under the photo.",
      alt: "Up to 160 characters.",
      onHome: "Show it on the site first.",
    });
    expect(checkEditPhoto({ ...f, caption: "x".repeat(81) }).ok).toBe(false);
  });
  it("the Home line", () => {
    expect(homeLine(1)).toBe(
      "Slot 1 of 4 on Home. Four can be on Home at once.",
    );
  });
});
