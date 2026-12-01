// The admin Gallery (§9.18): the header line, the star rules and the words. Pure.
import { OCCASIONS } from "@/lib/constants";

export const HOME_PICKS = 4;
export const GALLERY_ADMIN_PAGE = 20;

export type AdminGalleryPhoto = {
  id: number;
  caption: string;
  altText: string;
  imagePath: string | null;
  occasion: string | null;
  showing: boolean;
  position: number;
  homeOrder: number | null;
};

/** “30 photos · 28 showing · 4 on Home”. */
export function galleryHeader(list: AdminGalleryPhoto[]) {
  const n = list.length;
  return `${n} ${n === 1 ? "photo" : "photos"} · ${list.filter((p) => p.showing).length} showing · ${
    list.filter((p) => p.homeOrder !== null).length
  } on Home`;
}

/** “Birthdays”, “Kids’ parties”, or “No occasion”. */
export const occasionWords = (key: string | null) =>
  OCCASIONS.find((o) => o.key === key)?.label ?? "No occasion";

export type StarOutcome = "added" | "removed" | "full" | "hidden";

/**
 * The star “On Home” (§9.18): on → off; off → added at the end of ON HOME, unless four are already there (“full”)
 * or the photo is hidden (“hidden”) — those change nothing.
 */
export function starOutcome(
  photo: AdminGalleryPhoto,
  list: AdminGalleryPhoto[],
): StarOutcome {
  if (photo.homeOrder !== null) return "removed";
  if (!photo.showing) return "hidden";
  return list.filter((p) => p.homeOrder !== null).length >= HOME_PICKS
    ? "full"
    : "added";
}

export const GALLERY_WORDS = {
  full: "Four photos can be on Home — take one off first.",
  hidden: "Show it on the site first.",
};
