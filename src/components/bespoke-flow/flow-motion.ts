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

/** The longest a pressed card's press is waited for before its step leaves (ms; ANIM-07's release is 340: the step starts leaving as it settles). */
const PRESS_WAIT_MS = 280;

/** Resolves once `el`'s press (ANIM-07) has played to its end — at most PRESS_WAIT_MS. */
export function whenPressed(el: HTMLElement | null): Promise<void> {
  const running = (el?.getAnimations() ?? []).filter(
    (a) => a.playState === "running",
  );
  if (!running.length) return Promise.resolve();
  return Promise.race([
    Promise.all(running.map((a) => a.finished.catch(() => {}))).then(() => {}),
    new Promise<void>((r) => setTimeout(r, PRESS_WAIT_MS)),
  ]);
}

/** The parts drawn on this screen: one drawn only for another width (display: none) takes no turn. */
function shown(box: HTMLElement, sel: string) {
  return [...box.querySelectorAll<HTMLElement>(sel)].filter(
    (p) => p.getClientRects().length > 0,
  );
}

/**
 * A step's parts (`[data-out]`, in order) glide a little to the left and fade, one after another (Bohoka 2026-12-17:
 * „sokkal smoothabb”: a short, even move instead of flying off the screen). They are gone (faded) at 70 % of their
 * move, so the next step starts coming in then, while the last ones finish.
 */
export const OUT = { ms: 340, stagger: 40, shift: 72, gone: 0.7 } as const;
export function sendOut(box: HTMLElement, done: () => void): () => void {
  const parts = shown(box, "[data-out]");
  const runs = parts.map((p, i) => {
    const rest = getComputedStyle(p).transform;
    const at = rest === "none" ? "" : ` ${rest}`;
    return p.animate(
      [
        { transform: `translateX(0)${at}`, opacity: 1 },
        { opacity: 0, offset: OUT.gone },
        { transform: `translateX(${-OUT.shift}px)${at}`, opacity: 0 },
      ],
      {
        duration: OUT.ms,
        delay: i * OUT.stagger,
        easing: "cubic-bezier(0.45, 0, 0.75, 0.4)",
        fill: "forwards",
      },
    );
  });
  const last = Math.max(0, parts.length - 1) * OUT.stagger + OUT.ms * OUT.gone;
  const timer = window.setTimeout(done, parts.length ? last : 0);
  return () => {
    clearTimeout(timer);
    for (const r of runs) r.cancel();
  };
}

/**
 * The next step's parts (`[data-pop]`, in order) come in one after another: from a little right and below, a touch
 * smaller and clear, they settle softly into place (no bounce: one smooth deceleration).
 */
export const POP = { ms: 620, stagger: 55 } as const;
export function popIn(box: HTMLElement): () => void {
  const runs = shown(box, "[data-pop]").map((p, i) =>
    p.animate(
      [
        {
          opacity: 0,
          transform: "translate(40px, 10px) scale(0.97)",
        },
        { opacity: 1, offset: 0.55 },
        { opacity: 1, transform: "none" },
      ],
      {
        duration: POP.ms,
        delay: i * POP.stagger,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "backwards",
      },
    ),
  );
  return () => {
    for (const r of runs) r.cancel();
  };
}
