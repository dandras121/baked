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

/** The longest a pressed card's press is waited for before its step leaves (ms; ANIM-07's release is 340). */
const PRESS_WAIT_MS = 420;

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

/** A step's parts (`[data-out]`, in order) leave to the left, one after another, speeding up (all within 0.6 s). */
export const OUT = { ms: 420, stagger: 45 } as const;
export function sendOut(box: HTMLElement, done: () => void): () => void {
  const parts = [...box.querySelectorAll<HTMLElement>("[data-out]")];
  const far = -(window.innerWidth + 80);
  const runs = parts.map((p, i) => {
    const from = p.getBoundingClientRect().left;
    return p.animate(
      [
        { transform: getComputedStyle(p).transform, opacity: 1 },
        { transform: `translateX(${far - from + 40}px)`, opacity: 0 },
      ],
      {
        duration: OUT.ms,
        delay: i * OUT.stagger,
        easing: "cubic-bezier(0.55, 0, 0.8, 0.35)",
        fill: "forwards",
      },
    );
  });
  let over = false;
  Promise.all(runs.map((r) => r.finished)).then(
    () => {
      if (!over) done();
    },
    () => {},
  );
  return () => {
    over = true;
    for (const r of runs) r.cancel();
  };
}

/** The next step's parts (`[data-pop]`, in order) pop up one after another (as a dialog pops, pop.ts). */
export const POP_STAGGER_MS = 80;
export function popIn(box: HTMLElement): () => void {
  const runs = [...box.querySelectorAll<HTMLElement>("[data-pop]")].map(
    (p, i) =>
      p.animate(
        [
          {
            offset: 0,
            opacity: 0,
            transform: "translateY(24px) scale(0.9)",
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          },
          {
            offset: 0.5,
            opacity: 1,
            transform: "translateY(-4px) scale(1.02)",
            easing: "cubic-bezier(0.45, 0, 0.55, 1)",
          },
          { offset: 1, opacity: 1, transform: "none" },
        ],
        { duration: 480, delay: i * POP_STAGGER_MS, fill: "backwards" },
      ),
  );
  return () => {
    for (const r of runs) r.cancel();
  };
}
