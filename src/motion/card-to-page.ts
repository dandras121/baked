// The cake page opens out of the cake card (Bohoka 2026-12-11, DEVIATIONS 10.D1): the card's picture turns into the
// cake page's main picture. On release on a card the picture's place on screen is noted; when the cake page mounts,
// a copy of its main picture starts exactly over the card's picture (the same size, cropped to the card's shape and
// corners) and grows into its own place, while the rest of the page fades in. transform, clip-path and opacity
// only (ANIMATIONS §1.3), 450 ms (under 1 s); reduced motion: the page simply appears (§1.4).
// Fluid (Bohoka 2026-12-11): the curve of the bottom sheet (ANIM-13, --ease-sheet) leaves at once and settles
// softly, so the picture answers the tap straight away; the copy is its own compositor layer; the page under it
// arrives with the copy, never after it.
import { isMotionReduced } from "./reduced-motion";

export const CARD_TO_PAGE_MS = 450;
const EASE = "cubic-bezier(0.32, 0.72, 0, 1)"; // --ease-sheet
/** A page that takes longer than this to arrive opens without the motion (the card is long out of mind). */
const STALE_MS = 4000;

type Box = { left: number; top: number; width: number; height: number };
/** Corner radii: top left, top right, bottom right, bottom left. */
type Radii = [number, number, number, number];

let memory: { path: string; box: Box; radii: Radii; at: number } | null = null;

const px = (v: string) => parseFloat(v) || 0;

/**
 * Where the copy starts: scaled down so it covers the card's picture, cropped to its shape, moved over it.
 * Pure: `w`, `h` are the page picture's own size, `card` the card picture's box on screen.
 */
export function cardStart(card: Box, w: number, h: number, radii: Radii) {
  const s = Math.max(card.width / w, card.height / h);
  const ix = (w - card.width / s) / 2;
  const iy = (h - card.height / s) / 2;
  const r = radii.map((v) => `${(v / s).toFixed(2)}px`).join(" ");
  return {
    transform: `translate(${(card.left - s * ix).toFixed(2)}px, ${(card.top - s * iy).toFixed(2)}px) scale(${s.toFixed(4)})`,
    clipPath: `inset(${iy.toFixed(2)}px ${ix.toFixed(2)}px round ${r})`,
  };
}

let warmed = false;
/**
 * Loads and sets up the cake page's code ahead of the tap (with a card on the page: once the page is idle, or when a
 * cursor or finger reaches a card), so opening a card has nothing left to prepare and the motion starts at once.
 */
export function warmCakePage(e?: Event) {
  if (warmed) return;
  const t = e?.target as Element | null | undefined;
  if (
    e
      ? !t?.closest?.("[data-cake-card]")
      : !document.querySelector("[data-cake-card]")
  )
    return;
  warmed = true;
  import("@/components/cake-page/cake-page").catch(() => {
    warmed = false;
  });
}

/** Click (capture) anywhere: a plain click on a cake card's link notes where its picture is. */
export function rememberCardOpen(e: MouseEvent) {
  memory = null;
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
    return;
  const link = (e.target as Element | null)?.closest?.("a[href]");
  const card = link?.closest<HTMLElement>("[data-cake-card]");
  const picture = card?.querySelector<HTMLElement>("[data-media]");
  if (!link || !card || !picture || isMotionReduced()) return;
  const path = new URL((link as HTMLAnchorElement).href).pathname;
  if (!path.startsWith("/cakes/")) return;
  const r = picture.getBoundingClientRect();
  const c = getComputedStyle(card);
  const p = getComputedStyle(picture.parentElement ?? picture);
  memory = {
    path,
    box: { left: r.left, top: r.top, width: r.width, height: r.height },
    // The card rounds the picture's top corners; the picture its own bottom ones (if any).
    radii: [
      px(c.borderTopLeftRadius),
      px(c.borderTopRightRadius),
      px(p.borderBottomRightRadius),
      px(p.borderBottomLeftRadius),
    ],
    at: performance.now(),
  };
}

/**
 * On the cake page's first layout: plays the way out of the card onto `target` (the main picture) when the visitor
 * came from a card just now. Returns a cleanup for leaving the page mid-way.
 */
/** Whether the page at `path` is about to open out of a card (so nothing else opens it). */
export function cardOpens(path: string) {
  return (
    !!memory &&
    memory.path === path &&
    performance.now() - memory.at <= STALE_MS &&
    !isMotionReduced()
  );
}

export function playCardToPage(target: HTMLElement | null): () => void {
  const m = memory;
  if (
    !m ||
    !target ||
    m.path !== location.pathname ||
    performance.now() - m.at > STALE_MS ||
    isMotionReduced() ||
    target.querySelector("video")
  )
    return () => {};
  const w = target.offsetWidth;
  const h = target.offsetHeight;
  if (!w || !h) return () => {};
  const main = target.closest("main");
  const copy = target.cloneNode(true) as HTMLElement;
  copy.removeAttribute("data-item");
  copy.removeAttribute("data-slide");
  copy.setAttribute("aria-hidden", "true");
  copy.inert = true;
  copy.dataset.cardMorph = "";
  const from = cardStart(m.box, w, h, m.radii);
  const radius = getComputedStyle(target).borderTopLeftRadius;
  Object.assign(copy.style, {
    position: "fixed",
    left: "0",
    top: "0",
    right: "auto",
    bottom: "auto",
    width: `${w}px`,
    height: `${h}px`,
    margin: "0",
    zIndex: "1", // under the sticky header
    pointerEvents: "none",
    transformOrigin: "0 0",
    willChange: "transform, clip-path",
    backfaceVisibility: "hidden",
    transform: from.transform,
    clipPath: from.clipPath,
  });
  // Until the copy has landed the real picture waits unseen and the page is clear; the copy sits over the card.
  target.style.opacity = "0";
  if (main) main.style.opacity = "0";
  document.body.append(copy);

  let done = false;
  let fade: Animation | undefined;
  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    fade?.cancel(); // left mid-way: the next page is not faded
    copy.remove();
    target.style.opacity = "";
    if (main) main.style.opacity = "";
  };
  // The motion starts once the new page has been drawn: the copy waits over the card (where the motion starts)
  // through the new page's first, heavy frame, so no part of the motion is spent inside it (WebKit), and by then
  // the router has put the page at its scroll position (the picture's place is final). Two frames, about 33 ms.
  let frame = 0;
  const start = () => {
    memory = null; // played once
    const t = target.getBoundingClientRect();
    const slide = copy.animate(
      [
        { transform: from.transform, clipPath: from.clipPath },
        {
          transform: `translate(${t.left}px, ${t.top}px) scale(1)`,
          clipPath: `inset(0px 0px round ${radius})`,
        },
      ],
      { duration: CARD_TO_PAGE_MS, easing: EASE, fill: "forwards" },
    );
    if (main) {
      main.style.opacity = "";
      // The page comes up while the picture travels (from a tenth to just past half way), so it is there when
      // the picture lands.
      fade = main.animate(
        [
          { opacity: 0 },
          { opacity: 0, offset: 0.1 },
          { opacity: 1, offset: 0.6 },
          { opacity: 1 },
        ],
        { duration: CARD_TO_PAGE_MS, easing: "linear" },
      );
    }
    slide.onfinish = finish;
    slide.oncancel = finish;
  };
  frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(start);
  });
  return finish;
}
