/**
 * The bespoke enquiry's motions (Bohoka 2026-12-16). Transform and opacity only, each under 1 s, reduced motion =
 * instant (the callers skip them: isMotionReduced).
 */
import { ENTRANCE_MS, entranceKeyframes } from "@/motion/page-entrance";
import { TILE_POP_MS } from "./steps";

/**
 * “Start enquiry”: the first step comes in as a page opens (the rise and its bounces, page-entrance.ts), only from
 * the right instead of from below („ugyanúgy, mint a normál oldalnyitó animáció, csak jobbról balra”).
 */
export const SLIDE_MS = ENTRANCE_MS;
export function slideKeyframes(width: number): Keyframe[] {
  return entranceKeyframes(width).map((f) => ({
    ...f,
    transform: String(f.transform).replace("translateY", "translateX"),
  }));
}

/** The step left behind goes once the new one covers it (as the old page does: page-entrance.css). */
export const COVERED_AT = 480 / ENTRANCE_MS;

/** A picture pops: from small and clear, a little past its size, back, at rest (the overlays' pop, pop.ts). */
export const TILE_POP: { ms: number; keyframes: Keyframe[] } = {
  ms: TILE_POP_MS,
  keyframes: [
    {
      offset: 0,
      opacity: 0,
      transform: "scale(0.4)",
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    },
    {
      offset: 0.55,
      opacity: 1,
      transform: "scale(1.07)",
      easing: "cubic-bezier(0.45, 0, 0.55, 1)",
    },
    {
      offset: 0.8,
      transform: "scale(0.985)",
      easing: "cubic-bezier(0.45, 0, 0.55, 1)",
    },
    { offset: 1, opacity: 1, transform: "none" },
  ],
};

/** The longest wait for the page's own opening before the pictures pop anyway (ms). */
const WAIT_MAX_MS = 2500;

/**
 * Runs `fn` once the page is still: its opening (the rise inside the site, html[data-entering]; a page change held
 * at its click, html[data-page-held]; the whole-page reveal, a view transition) is over. Waits two frames first: the
 * rise is set up just after the new page's own effects (page-shell/page-entrance.tsx). Returns a stop.
 */
export function afterPageOpens(fn: () => void): () => void {
  const html = document.documentElement;
  const doc = document as Document & { activeViewTransition?: unknown };
  const busy = () =>
    html.hasAttribute("data-entering") ||
    html.hasAttribute("data-page-held") ||
    html.hasAttribute("data-page-reveal") ||
    !!doc.activeViewTransition;
  let frame = 0;
  let frames = 0;
  const start = performance.now();
  const tick = (now: number) => {
    frames += 1;
    if (frames > 2 && (!busy() || now - start > WAIT_MAX_MS)) return fn();
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
