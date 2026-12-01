import { describe, expect, it } from "vitest";
import {
  galleryHeader,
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
