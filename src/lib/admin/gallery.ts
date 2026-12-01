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
  focalX: number;
  focalY: number;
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

export const CAPTION_MAX = 80;
export const ALT_MAX = 160;

export type EditPhotoForm = {
  caption: string;
  occasion: string | null;
  alt: string;
  showing: boolean;
  onHome: boolean;
  focalX: number;
  focalY: number;
};
export type EditPhotoErrors = Partial<
  Record<"caption" | "alt" | "onHome", string>
>;

/**
 * Edit photo · Save (§9.18): a caption (required, up to 80); a photo shows only with a caption; Show on Home only for
 * a photo that shows; the description up to 160. Hidden takes it off Home.
 */
export function checkEditPhoto(f: EditPhotoForm) {
  const caption = f.caption.trim().replace(/\s+/g, " ");
  const alt = f.alt.trim();
  const errors: EditPhotoErrors = {};
  if (!caption || caption.length > CAPTION_MAX)
    errors.caption =
      "Give it a caption — up to 80 characters. It shows under the photo.";
  if (alt.length > ALT_MAX) errors.alt = "Up to 160 characters.";
  if (f.onHome && !f.showing) errors.onHome = GALLERY_WORDS.hidden;
  const occasion = OCCASIONS.some((o) => o.key === f.occasion)
    ? f.occasion
    : null;
  const clamp = (n: number) =>
    Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.5;
  return Object.keys(errors).length
    ? ({ ok: false, errors } as const)
    : ({
        ok: true,
        value: {
          caption,
          occasion,
          alt,
          showing: f.showing,
          onHome: f.onHome && f.showing,
          focalX: clamp(f.focalX),
          focalY: clamp(f.focalY),
        },
      } as const);
}

/** “Slot 1 of 4 on Home. Four can be on Home at once.” or how to put it there. */
export function homeLine(slot: number | null) {
  return slot
    ? `Slot ${slot} of ${HOME_PICKS} on Home. Four can be on Home at once.`
    : "Four can be on Home at once; the newest photos fill the gaps.";
}
