// What both upload routes do with a file once it is here (§9.13): a photo, a video (answered at once, converted after
// the answer) or a video's new cover.
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import {
  addCakePhoto,
  finishCakeVideo,
  setVideoCover,
  startCakeVideo,
  type AdminMedia,
} from "@/db/cake-media-repo";
import { setCardVideo } from "@/db/card-video-repo";
import { setPagePhoto } from "@/db/page-photo-repo";
import { addGalleryPhoto, replaceGalleryPhoto } from "@/db/admin-gallery-repo";
import type { AdminGalleryPhoto } from "@/lib/admin/gallery";
import { isPageSlot, type PagePhoto } from "@/lib/page-photos";
import { connect } from "@/db/client";
import type { CardVideo } from "@/lib/home-content";
import { CAKE_PHOTO, PHOTO_WORDS } from "@/lib/uploads/cake-photo";
import { CAKE_VIDEO, VIDEO_WORDS } from "@/lib/uploads/cake-video";
import { CARD_VIDEO, CARD_VIDEO_WORDS } from "@/lib/uploads/video-rules";

/**
 * card: the card video (one per cake, converted before the answer; the old one stays until then). page: a page photo
 * (§9.12), its slot instead of a cake. gallery: a gallery photo (§9.18) — new, or a Replace for mediaId.
 */
export type MediaKind =
  "photo" | "video" | "cover" | "card" | "page" | "gallery";
const KINDS: MediaKind[] = [
  "photo",
  "video",
  "cover",
  "card",
  "page",
  "gallery",
];
export const kindOf = (v: unknown): MediaKind =>
  KINDS.includes(v as MediaKind) ? (v as MediaKind) : "photo";
export const isVideo = (k: MediaKind) => k === "video" || k === "card";
export const maxBytes = (k: MediaKind) =>
  k === "video"
    ? CAKE_VIDEO.maxBytes
    : k === "card"
      ? CARD_VIDEO.maxBytes
      : CAKE_PHOTO.maxBytes;
export const tooBig = (k: MediaKind, bytes: number) =>
  k === "video"
    ? VIDEO_WORDS.size(bytes)
    : k === "card"
      ? CARD_VIDEO_WORDS.size(bytes)
      : PHOTO_WORDS.size(bytes);
export const TYPES = {
  photo: ["image/jpeg", "image/png", "image/heic", "image/heif"],
  video: ["video/mp4", "video/quicktime"],
};

type Db = ReturnType<typeof connect>["db"];

export async function handleMedia(
  db: Db,
  input: {
    cakeId: number;
    kind: MediaKind;
    mediaId?: number;
    slot?: string;
    data: Buffer;
  },
): Promise<{
  media?: AdminMedia;
  poster?: string;
  card?: CardVideo;
  page?: PagePhoto;
  gallery?: AdminGalleryPhoto;
  words?: string;
}> {
  if (input.kind === "gallery") {
    const r = input.mediaId
      ? await replaceGalleryPhoto(db, input.mediaId, input.data)
      : await addGalleryPhoto(db, input.data);
    return r.ok ? { gallery: r.photo } : { words: r.words };
  }
  if (input.kind === "page") {
    if (!isPageSlot(input.slot))
      return { words: "Nothing was changed — please try again." };
    const r = await setPagePhoto(db, input.slot, input.data);
    return r.ok ? { page: r.photo } : { words: r.words };
  }
  if (input.kind === "card") {
    const r = await setCardVideo(db, input.cakeId, input.data);
    return r.ok ? { card: r.video } : { words: r.words };
  }
  if (input.kind === "cover") {
    const r = await setVideoCover(
      db,
      input.cakeId,
      Number(input.mediaId),
      input.data,
    );
    return r.ok ? { poster: r.poster } : { words: r.words };
  }
  if (input.kind === "video") {
    const r = await startCakeVideo(db, input.cakeId);
    if (!r.ok) return { words: r.words };
    const { cakeId, data } = input;
    // The conversion runs after the answer; the tile shows “Preparing the video…” until it is ready.
    after(async () => {
      const c = connect();
      try {
        await finishCakeVideo(c.db, cakeId, r.media.id, data);
        // The cake page shows it from the next load, even when the admin page was closed meanwhile.
        try {
          revalidatePath("/cakes/[slug]", "page");
        } catch {
          // Outside a request (tests): nothing to refresh.
        }
      } finally {
        await c.close();
      }
    });
    return { media: r.media };
  }
  const r = await addCakePhoto(db, input.cakeId, input.data);
  return r.ok ? { media: r.media } : { words: r.words };
}
