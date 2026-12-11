// The cake page opens out of the cake card (Bohoka 2026-12-11, DEVIATIONS 10.D1): the card's picture turns into the
// cake page's main picture. On release on a card the picture's place on screen is noted; when the cake page mounts,
// a copy of its main picture starts exactly over the card's picture (the same size, cropped to the card's shape and
// corners) and grows into its own place, while the rest of the page fades in. transform, clip-path and opacity
// only (ANIMATIONS §1.3), 480 ms (under 1 s), the curve of the old card opening (cakeCard.easing); reduced motion:
// the page simply appears (§1.4).
import data from "./keyframes.json";
import { isMotionReduced } from "./reduced-motion";

export const CARD_TO_PAGE_MS = 480;
const EASE = data.cakeCard.easing;
/** A page that takes longer than this to arrive opens without the motion (the card is long out of mind). */
const STALE_MS = 4000;

type Box = { left: number; top: number; width: number; height: number };
/** Corner radii: top left, top right, bottom right, bottom left. */
type Radii = [number, number, number, number];

let memory: { path: string; box: Box; radii: Radii; at: number } | null =
  null;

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
    transform: from.transform,
    clipPath: from.clipPath,
  });
  // Until the copy has landed the real picture waits unseen and the page is clear; the copy sits over the card.
  target.style.opacity = "0";
  if (main) main.style.opacity = "0";
  document.body.append(copy);

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    copy.remove();
    target.style.opacity = "";
    if (main) main.style.opacity = "";
  };
  // The motion starts once the new page has been drawn twice: by then the router has put it at its scroll
  // position (the picture's place is final), and a slow first frame (WebKit) cannot swallow the motion.
  let frame = 0;
  let frames = 0;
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
      main.animate(
        [{ opacity: 0 }, { opacity: 0, offset: 0.25 }, { opacity: 1 }],
        { duration: CARD_TO_PAGE_MS, easing: "linear" },
      );
    }
    slide.onfinish = finish;
    slide.oncancel = finish;
  };
  const wait = () => {
    if (++frames < 2) frame = requestAnimationFrame(wait);
    else start();
  };
  frame = requestAnimationFrame(wait);
  return finish;
}
