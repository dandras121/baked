import { isMotionReduced } from "./reduced-motion";

/**
 * A press that cannot go on because something is missing or wrong (Bohoka 2026-12-16: „szépen lassan … görgessen
 * föl az oldal, ahol a probléma van, ne csak úgy odaugorjon. És mindig görgessen oda”): the page glides to the
 * first problem — the field, its label and its message, in the middle of the space under the header (or from its
 * top, when it is taller than that) — then the focus goes into it (SITE-FLOWS §10.8). Already in full view: no
 * scroll, only the focus. Reduced motion: the page is put there at once. The visitor's own wheel, touch or key
 * stops the glide where it is. Under 1 s (ANIMATIONS §1); scrolling is not a layout change.
 */

const MARGIN = 24;
let running: (() => void) | null = null;
/** The field the running glide goes to: asked again for it (the page's check, then the server's), it goes on. */
let runningFor: HTMLElement | null = null;

/** Ease in and out, the site's move curve (--ease-in-out) in shape. */
const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/** How long the glide takes for a distance: about half a second, up to 0.9 s for a long way. */
export const glideMs = (distance: number) =>
  Math.round(Math.min(900, Math.max(450, 300 + Math.abs(distance) * 0.35)));

function boxOf(el: HTMLElement, room: number): DOMRect {
  const parts: Element[] = [el];
  if ("labels" in el && (el as HTMLInputElement).labels)
    parts.push(...Array.from((el as HTMLInputElement).labels ?? []));
  for (const id of (el.getAttribute("aria-describedby") ?? "").split(/\s+/)) {
    const d = id && document.getElementById(id);
    if (d) parts.push(d);
  }
  const field = el.closest("[data-field], fieldset");
  if (field && field.getBoundingClientRect().height <= room) parts.push(field);
  const rects = parts
    .map((p) => p.getBoundingClientRect())
    .filter((r) => r.width || r.height);
  if (!rects.length) return el.getBoundingClientRect();
  const top = Math.min(...rects.map((r) => r.top));
  const bottom = Math.max(...rects.map((r) => r.bottom));
  return new DOMRect(rects[0].left, top, rects[0].width, bottom - top);
}

/** Where the window should be scrolled so the problem shows, or null when it already does. */
export function targetScroll(
  box: { top: number; bottom: number },
  view: { top: number; bottom: number; scrollY: number; maxScroll: number },
): number | null {
  if (box.top >= view.top && box.bottom <= view.bottom) return null;
  const room = view.bottom - view.top;
  const height = box.bottom - box.top;
  const delta =
    height <= room
      ? box.top - (view.top + (room - height) / 2)
      : box.top - view.top;
  return Math.max(
    0,
    Math.min(view.maxScroll, Math.round(view.scrollY + delta)),
  );
}

export function revealProblem(el: HTMLElement | null | undefined) {
  if (!el || (running && runningFor === el)) return;
  running?.();
  const root = document.documentElement;
  const cs = getComputedStyle(root);
  const header = parseFloat(cs.scrollPaddingTop) || 0;
  const cookie = parseFloat(cs.getPropertyValue("--cookie-space")) || 0;
  const view = {
    top: header + MARGIN,
    bottom: window.innerHeight - cookie - MARGIN,
    scrollY: window.scrollY,
    maxScroll: root.scrollHeight - window.innerHeight,
  };
  const to = targetScroll(boxOf(el, view.bottom - view.top), view);
  const focus = () => el.focus({ preventScroll: true });
  if (to === null || to === window.scrollY) return focus();
  if (isMotionReduced()) {
    window.scrollTo({ top: to, behavior: "instant" });
    return focus();
  }
  const from = window.scrollY;
  const duration = glideMs(to - from);
  const start = performance.now();
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const e of ["wheel", "touchstart", "keydown"] as const)
      window.removeEventListener(e, takeOver);
    running = null;
    runningFor = null;
  };
  // The visitor scrolls or types: the glide stops where it is; the focus still goes to the problem.
  const takeOver = () => {
    stop();
    focus();
  };
  for (const e of ["wheel", "touchstart", "keydown"] as const)
    window.addEventListener(e, takeOver, { passive: true });
  running = stop;
  runningFor = el;
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    window.scrollTo({
      top: from + (to - from) * easeInOut(t),
      behavior: "instant",
    });
    if (t < 1) frame = requestAnimationFrame(step);
    else {
      stop();
      focus();
    }
  };
  frame = requestAnimationFrame(step);
}
