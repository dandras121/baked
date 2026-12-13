// The page entrance (Bohoka 2026-12-13, DEVIATIONS): when a new page opens, it rises in from the bottom of the
// screen, bounces off the header two or three times, each bounce smaller, and settles, filling the page.
// transform only (ANIMATIONS §1.3), 820 ms (under 1 s, §1.1), reduced motion: the page simply appears (§1.4).
// The header stays put (it lives in the layout, path A); only the content under it moves.
//
// It does not run where a motion of its own already opens the page:
// - the phone / tablet menu (ANIM-03), which reveals the new page under its circles;
// - back and forward (as ANIM-08: no motion on history steps);
// - one checkout step to the next (ANIM-18);
// - a cake card opening its cake page (card-to-page.ts);
// - the first load of a visit, a reload, or the same page with another query or #hash.
import { isMotionReduced } from "./reduced-motion";

export const ENTRANCE_MS = 820;

/** The rise ends here (ms); then the bounces: [peak, back at the header] for each, smaller each time. */
const RISE_MS = 360;
const BOUNCES: readonly (readonly [number, number, number])[] = [
  // [height as a share of the first bounce, ms to the peak, ms back to the header]
  [1, 120, 120],
  [0.36, 70, 70],
  [0.12, 40, 40],
];
/** Gravity-like: speeds up into the header, slows to each peak. */
const INTO = "cubic-bezier(0.5, 0, 0.75, 0.3)";
const UP = "cubic-bezier(0.33, 1, 0.68, 1)";
const DOWN = "cubic-bezier(0.32, 0, 0.67, 0)";

/** The first bounce: 7 % of the way in, at most 48 px. */
export function firstBounce(distance: number) {
  return Math.round(Math.min(48, distance * 0.07));
}

/**
 * The keyframes: from `distance` px below (the content's top at the bottom of the screen) up to the header,
 * then the bounces. Pure.
 */
export function entranceKeyframes(distance: number): Keyframe[] {
  const total =
    RISE_MS + BOUNCES.reduce((sum, [, up, down]) => sum + up + down, 0);
  const h = firstBounce(distance);
  const frames: Keyframe[] = [
    { offset: 0, transform: `translateY(${distance}px)`, easing: INTO },
  ];
  let t = RISE_MS;
  frames.push({ offset: t / total, transform: "translateY(0px)", easing: UP });
  for (const [share, up, down] of BOUNCES) {
    t += up;
    frames.push({
      offset: t / total,
      transform: `translateY(${Math.round(h * share)}px)`,
      easing: DOWN,
    });
    t += down;
    frames.push({
      offset: t / total,
      transform: "translateY(0px)",
      easing: UP,
    });
  }
  frames[frames.length - 1] = { offset: 1, transform: "none" };
  return frames;
}

const CHECKOUT_STEP = /^\/order\/(when|details|pay)\/?$/;

/** Whether the move from `from` to `to` opens with the entrance. Pure: the moments are passed in. */
export function entranceRuns(p: {
  from: string | null;
  to: string;
  reduced: boolean;
  /** The menu (ANIM-03) or a cake card (card-to-page) has the page change. */
  handled: boolean;
  /** Back or forward. */
  history: boolean;
}) {
  if (p.from === null || p.from === p.to) return false;
  if (p.reduced || p.handled || p.history) return false;
  if (CHECKOUT_STEP.test(p.from) && CHECKOUT_STEP.test(p.to)) return false;
  return true;
}

/** Notes older than this are forgotten (the page they were for never came). */
const NOTE_MS = 3000;
let skipAt = 0;
let popAt = 0;
const fresh = (at: number) => at > 0 && performance.now() - at < NOTE_MS;

/** The next page change opens without the entrance (ANIM-03 has it). */
export function skipNextEntrance() {
  skipAt = performance.now();
}

/** Back or forward was pressed. */
export function notePopState() {
  popAt = performance.now();
}

/** Read and forget the notes (once per page change). */
export function takeNotes() {
  const notes = { skipped: fresh(skipAt), history: fresh(popAt) };
  skipAt = 0;
  popAt = 0;
  return notes;
}

/** Plays the entrance on the content under the header; returns a stop. */
export function playEntrance(content: HTMLElement): () => void {
  if (isMotionReduced()) return () => {};
  const header = content.previousElementSibling;
  const top = Math.max(0, header?.getBoundingClientRect().bottom ?? 0);
  const distance = Math.round(window.innerHeight - top);
  if (distance <= 0) return () => {};
  // Nothing below the page grows while the content is pushed down (no scrollbar jump, no layout shift).
  const page = content.parentElement;
  page?.setAttribute("data-entering", "");
  const run = content.animate(entranceKeyframes(distance), {
    duration: ENTRANCE_MS,
  });
  const done = () => {
    // A newer entrance may have started on the same content (cancelled this one): it keeps the clip.
    if (
      !content
        .getAnimations()
        .some((a) => a !== run && a.playState === "running")
    )
      page?.removeAttribute("data-entering");
  };
  run.finished.then(done, done);
  return () => run.cancel();
}
