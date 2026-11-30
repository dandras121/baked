// Page photos (§9.12; Bohoka 2026-11-30: the two About Linda photos). Each slot keeps its drawn box at every width
// (§0.6); the photo fills it around Linda's focal point. The words for the admin rows.
export const PAGE_PHOTO_SLOTS = [
  {
    slot: "about-portrait",
    label: "About Linda — the portrait",
    page: "/about",
    /** The desktop box (518:2688), width / height, for the admin preview. */
    aspect: 424 / 601,
  },
  {
    slot: "about-community",
    label: "About Linda — the community photo",
    page: "/about",
    aspect: 685 / 343,
  },
] as const;

export type PageSlot = (typeof PAGE_PHOTO_SLOTS)[number]["slot"];
export const isPageSlot = (s: unknown): s is PageSlot =>
  PAGE_PHOTO_SLOTS.some((p) => p.slot === s);

export type PagePhoto = {
  src: string;
  alt: string;
  focalX: number;
  focalY: number;
};

export const PAGE_ALT_MAX = 160;
