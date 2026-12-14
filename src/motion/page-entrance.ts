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
 * The view transition React started for the page change being committed (React starts it; the entrance needs to
 * know when the browser shows it, or skips it). Kept by wrapping `document.startViewTransition` once.
 */
let transition: ViewTransition | null = null;
let tracking = false;
export function trackViewTransitions() {
  if (tracking || !hasViewTransitions()) return;
  tracking = true;
  const start = document.startViewTransition;
  document.startViewTransition = function (
    this: Document,
    ...args: Parameters<Document["startViewTransition"]>
  ) {
    const vt = start.apply(this, args);
    transition = vt;
    const forget = () => {
      if (transition === vt) transition = null;
    };
    vt.finished.then(forget, forget);
    return vt;
  } as Document["startViewTransition"];
}

/** Whether a view transition is running (started and not yet finished). */
export function inViewTransition() {
  return transition !== null;
}

/** How long the entrance waits for the browser to show the transition before it lets the new page simply settle. */
export const GIVE_UP_MS = 3000;

const entranceAnimations = () =>
  document
    .getAnimations()
    .filter(
      (a): a is CSSAnimation =>
        a instanceof CSSAnimation &&
        a.animationName.startsWith("bbl-page-entrance"),
    );
const isPicture = (a: Animation) =>
  Boolean((a.effect as KeyframeEffect | null)?.pseudoElement);

/** A frame this much later than the one before was a slow one (the browser drew the transition's first frame). */
const SLOW_FRAME_MS = 100;

/**
 * Runs the view-transition entrance from the first frame actually on screen (page-entrance.css has the motion).
 * - It starts once the browser shows the transition and draws its frames on time, all its parts together at 0 (the
 *   live page's rise and the old page's picture). Till then everything waits at its start (page-entrance.css holds it
 *   till `data-entrance-run`, the pictures' too, from their first frame), the screen showing the old page still. The
 *   first frames of a transition can take long (Safari: the pictures and the rising page are drawn, about 170 ms on
 *   an iPhone); a rise started in them went on without the screen, which then showed it half-way and jumped
 *   (Bohoka 2026-12-14: „félúton … aztán hirtelen ugrott”). So it starts in the second frame after the transition is
 *   shown, or in the third when the second came slow: one frame later than at once, two at most.
 * - It ends when the live page has settled, never sooner: the browser may drop the old page's picture half-way (Safari
 *   skips a transition when its toolbar changes size), and the page then rises on to its place instead of jumping
 *   there.
 * - Should the browser skip the transition before showing it, the live page rises on its own, the same way.
 * `done` runs once it has finished (or never started, GIVE_UP_MS). Returns a stop.
 */
export function runOnScreen(done: () => void): () => void {
  let frame = 0;
  let stopped = false;
  const root = document.documentElement;
  const end = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(giveUp);
    cancelAnimationFrame(frame);
    delete root.dataset.entranceRun;
    done();
  };
  const start = () => {
    clearTimeout(giveUp);
    const live = entranceAnimations().find(
      (a) => a.animationName === "bbl-page-entrance" && !isPicture(a),
    );
    if (!live) return end();
    // page-entrance.css: all its parts set off together from their start.
    root.dataset.entranceRun = "";
    // Its motion over (ENTRANCE_MS; the run then rests, page-entrance.css), it lets go two frames later. Should no
    // frame come (a hidden tab), the run's own end lets go.
    const watch = () => {
      frame = requestAnimationFrame(() => {
        if (live.playState === "idle") return end();
        if (Number(live.currentTime ?? 0) < ENTRANCE_MS) return watch();
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(end);
        });
      });
    };
    watch();
    live.finished.then(end, end);
  };
  // Frame by frame: everything held at its start until the slow first frame is behind it.
  const onScreen = () => {
    if (stopped) return;
    let frames = 0;
    let last = 0;
    const wait = (now: number) => {
      if (stopped) return;
      frames += 1;
      if (frames === 3 || (frames === 2 && now - last < SLOW_FRAME_MS))
        return start();
      last = now;
      frame = requestAnimationFrame(wait);
    };
    frame = requestAnimationFrame(wait);
  };
  const giveUp = setTimeout(end, GIVE_UP_MS);
  if (transition) transition.ready.then(onScreen, onScreen);
  else onScreen();
  return () => {
    stopped = true;
    clearTimeout(giveUp);
    cancelAnimationFrame(frame);
    delete root.dataset.entranceRun;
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
