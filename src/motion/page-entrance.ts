// The page entrance (Bohoka 2026-12-13, DEVIATIONS): when a new page opens, it rises in from the bottom of the
// screen, bounces off the header two or three times, each bounce smaller, and settles, filling the page.
// transform only (ANIMATIONS §1.3), 940 ms (under 1 s, §1.1), reduced motion: the page simply appears (§1.4).
// The header stays put (it lives in the layout, path A); only the content under it moves.
// Fluid (Bohoka 2026-12-14: „ne legyen szünet a gombnyomás és az animáció között … ne legyen töltés közte”):
// where the browser has view transitions, the old page stays on screen, exactly as it was, and the new page's screen
// slides up over it (entrance-frame.tsx, page-entrance.css); the rise starts moving on the first frame. Elsewhere
// the content itself rises (playEntrance below) over the page's own background.
//
// It does not run where a motion of its own already opens the page:
// - the phone / tablet menu (ANIM-03), which reveals the new page under its circles;
// - back and forward (as ANIM-08: no motion on history steps);
// - one checkout step to the next (ANIM-18);
// - a cake card opening its cake page (card-to-page.ts);
// - the first load of a visit, a reload, or the same page with another query or #hash.
import { cardOpens } from "./card-to-page";
import { isMotionReduced } from "./reduced-motion";

export const ENTRANCE_MS = 940;

/** The rise ends here (ms); then the bounces: [peak, back at the header] for each, smaller each time. */
const RISE_MS = 480;
const BOUNCES: readonly (readonly [number, number, number])[] = [
  // [height as a share of the first bounce, ms to the peak, ms back to the header]
  [1, 120, 120],
  [0.36, 70, 70],
  [0.12, 40, 40],
];
/**
 * Into the header: starts slowly and speeds up all the way, arriving as fast as before (Bohoka 2026-12-14: „induljon
 * lassabban, és minél feljebb csúszik, úgy gyorsuljon fel”); slows to each peak (page-entrance.css too).
 */
const INTO = "cubic-bezier(0.5, 0, 0.75, 0.47)";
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

/**
 * The address being rendered: noted by PageEntrance, which renders before the page's entrance frame (PageShell), so
 * the frame knows where it is without reading the address itself (a hook there would block the 404's prerender).
 */
let renderingPath: string | null = null;
export function noteRenderingPath(path: string) {
  renderingPath = path;
}
export function readRenderingPath() {
  return renderingPath;
}

/** The page shown before this change (set once a page change has committed). */
let shownPath: string | null = null;
export function notePath(path: string) {
  shownPath = path;
}

/**
 * Whether the page change to `to`, being rendered now, opens with the entrance. Reads the notes without forgetting
 * them, so it may run during render (React renders a page reached by Back inside the popstate event itself).
 */
export function wouldEnter(to: string) {
  if (typeof window === "undefined") return false;
  return entranceRuns({
    from: shownPath,
    to,
    reduced: isMotionReduced(),
    handled: fresh(skipAt) || cardOpens(to),
    history: fresh(popAt) || window.event?.type === "popstate",
  });
}

/** Whether the browser keeps the old page on screen under the new one (view transitions). */
export function hasViewTransitions() {
  return typeof document !== "undefined" && "startViewTransition" in document;
}

/**
 * How long the entrance waits for the browser to start it. Safari can take most of a second to take the old page's
 * picture when it is scrolled far down (Bohoka's video 2026-12-14); counting 30 frames gave up first on a 120 Hz
 * iPhone and the new page appeared without the entrance.
 */
export const GIVE_UP_MS = 3000;

/**
 * The view-transition entrance counts from the first frame actually on screen. Showing a new page's first frames can
 * take the browser a while (Safari: about 170 ms on a phone-sized page), and the rise's clock would run on behind
 * them, so the page appeared already risen. When its first frame comes late (more than 50 ms after the one before)
 * the entrance goes on from where the screen last showed it (its start), once; then it runs freely. `done` runs when
 * it has finished (or never started, GIVE_UP_MS). Returns a stop.
 */
export function startOnFirstFrame(done: () => void): () => void {
  let frame = 0;
  let began = 0;
  let stopped = false;
  let runs: Animation[] = [];
  let last = 0;
  const end = () => {
    if (!stopped) done();
  };
  const restart = (at = 0) => runs.forEach((a) => (a.currentTime = at));
  const watch = (now: number) => {
    // Late, and the last frame shown was still the start: go on from there.
    const shown = Number(runs[0].currentTime ?? 0) - (now - last);
    if (now - last > 50 && shown <= 34) restart(Math.max(0, shown));
  };
  const look = (now: number) => {
    runs = document
      .getAnimations()
      .filter(
        (a) =>
          a instanceof CSSAnimation &&
          a.animationName.startsWith("bbl-page-entrance"),
      );
    // The new page's own run starts at once; the old picture's only when the browser shows the transition.
    if (runs.some((a) => (a.effect as KeyframeEffect | null)?.pseudoElement)) {
      restart();
      last = now;
      frame = requestAnimationFrame(watch);
      Promise.all(runs.map((a) => a.finished)).then(end, end);
    } else if (now - (began ||= now) < GIVE_UP_MS)
      frame = requestAnimationFrame(look);
    else end();
  };
  frame = requestAnimationFrame(look);
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
  };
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
