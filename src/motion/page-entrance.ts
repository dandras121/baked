// The page entrance (Bohoka 2026-12-13, DEVIATIONS): when a new page opens, it rises in from the bottom of the
// screen, bounces off the header two or three times, each bounce smaller, and settles, filling the page.
// transform only (ANIMATIONS §1.3), 940 ms (under 1 s, §1.1), reduced motion: the page simply appears (§1.4).
// The header stays put (it lives in the layout, path A); only the content under it moves.
// Fluid (Bohoka 2026-12-14: „ne legyen szünet a gombnyomás és az animáció között … ne legyen töltés közte”): the
// old page stays on screen, exactly as it was (a still copy, copyOldPage), and the new page rises over it
// (page-entrance.tsx, page-entrance.css). entranceKeyframes below is the motion's reference (the CSS has its numbers).
//
// It does not run where a motion of its own already opens the page:
// - the phone / tablet menu (ANIM-03), which reveals the new page under its circles;
// - back and forward (as ANIM-08: no motion on history steps);
// - one checkout step to the next (ANIM-18);
// - a cake card opening its cake page (card-to-page.ts);
// - the first load of a visit, a reload, or the same page with another query or #hash.
import { cardOpens } from "./card-to-page";
import { afterFrames, goTo, toTopHeld, type pageLink } from "./page-change";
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

/**
 * A copy of the page content as it is on screen now, taken just before the new page replaces it (page-entrance.tsx):
 * the old page, shown still under the rising new one (page-entrance.css). Not a browser picture (view transitions):
 * Safari cut those at its bottom toolbar, dropped them when the toolbar changed size as the page went to its top (the
 * old page vanished: a white flash), and on the iPad moved them out of step with the page (the new page's top hidden
 * under the old one), Bohoka's videos 2026-12-14. The copy is plain page: inert, hidden from assistive technology,
 * placed exactly where the content is, its scrolled parts, filled fields, stuck parts and drawn frames as they are,
 * and its motions going on from where they stand (the tapped button's press, ANIM-07, a hover's growth: a copy of
 * them at rest made them jump back at the tap, Bohoka 2026-12-14); what is pointed at, pressed or focused looks so. `headerBottom`: where the header ends (the copy shows below it). `hide`: a part
 * left out of the copy (a cake card's picture, which leaves the card: card-to-page.ts).
 */
export function copyOldPage(
  content: HTMLElement,
  headerBottom: number,
  hide?: Element,
) {
  const box = content.getBoundingClientRect();
  const copy = content.cloneNode(true) as HTMLElement;
  const from = [content, ...content.querySelectorAll<HTMLElement>("*")];
  const to = [copy, ...copy.querySelectorAll<HTMLElement>("*")];
  const index = new Map<Element, number>(from.map((el, i) => [el, i]));
  // What the copy cannot take over by itself, read before anything changes.
  const motions = document.getAnimations().flatMap((a) => {
    const effect = a.effect as KeyframeEffect | null;
    const i = effect?.target ? index.get(effect.target) : undefined;
    if (i === undefined || !effect) return [];
    const css = a instanceof CSSAnimation;
    return [
      {
        i,
        // A CSS animation comes with the copy by itself; any other (a script's, a transition) is made again.
        name: css ? a.animationName : null,
        keyframes: css ? [] : effect.getKeyframes(),
        timing: effect.getTiming(),
        composite: effect.composite,
        pseudo: effect.pseudoElement,
        time: Number(a.currentTime ?? 0),
        rate: a.playbackRate,
        paused: a.playState === "paused",
      },
    ];
  });
  // What is pointed at, pressed or focused: the copy is none of these, so it takes their look as it is.
  const states = from.flatMap((el, i) => {
    let on = false;
    try {
      on = el.matches(":hover, :active, :focus-visible");
    } catch {
      on = el.matches(":hover, :active");
    }
    if (!on) return [];
    const s = getComputedStyle(el);
    return [{ i, look: LOOK.map((p) => s.getPropertyValue(p)) }];
  });
  const stuck: { i: number; left: number; top: number }[] = [];
  const scrolled: { i: number; left: number; top: number }[] = [];
  from.forEach((el, i) => {
    const position = getComputedStyle(el).position;
    if (position === "sticky" || position === "fixed") {
      const r = el.getBoundingClientRect();
      stuck.push({ i, left: r.left, top: r.top });
    }
    if (el.scrollLeft || el.scrollTop)
      scrolled.push({ i, left: el.scrollLeft, top: el.scrollTop });
  });
  to.forEach((el, i) => {
    const was = from[i];
    el.removeAttribute("id");
    el.removeAttribute("name");
    el.removeAttribute("autofocus");
    if (el instanceof HTMLDialogElement && el.open) {
      // Shown as it was, but not an open dialog: an open one would lock the new page (the lightbox's page lock) and
      // count as a dialog left open.
      el.removeAttribute("open");
      el.style.display = "block";
    }
    if (el instanceof HTMLImageElement) {
      // Drawn at once from what is already loaded, never blank for a frame.
      el.decoding = "sync";
      el.loading = "eager";
    } else if (
      el instanceof HTMLInputElement &&
      was instanceof HTMLInputElement
    ) {
      el.value = was.value;
      el.checked = was.checked;
    } else if (
      el instanceof HTMLTextAreaElement &&
      was instanceof HTMLTextAreaElement
    ) {
      el.value = was.value;
    } else if (
      el instanceof HTMLSelectElement &&
      was instanceof HTMLSelectElement
    ) {
      el.selectedIndex = was.selectedIndex;
    }
  });
  const hidden = hide ? index.get(hide) : undefined;
  if (hidden !== undefined) to[hidden].style.visibility = "hidden";
  // (inline: under any motion, which the copy goes on with)
  for (const { i, look } of states)
    LOOK.forEach((p, k) => {
      if (look[k]) to[i].style.setProperty(p, look[k]);
    });
  copy.removeAttribute("data-page-content");
  copy.querySelectorAll("[data-skip-link]").forEach((el) => {
    el.removeAttribute("data-skip-link");
  });
  // A video or a canvas would load or draw anew: its current picture instead (a video not yet drawn keeps its own
  // still, the poster); a frame (iframe) would load anew: its box.
  to.forEach((el, i) => {
    const was = from[i];
    const video = was instanceof HTMLVideoElement;
    if (!video && !(was instanceof HTMLCanvasElement)) return;
    if (video && was.readyState < 2) return;
    const still = document.createElement("canvas");
    still.className = el.className;
    still.setAttribute("style", el.getAttribute("style") ?? "");
    still.width = (video ? was.videoWidth : was.width) || 1;
    still.height = (video ? was.videoHeight : was.height) || 1;
    try {
      still.getContext("2d")?.drawImage(was, 0, 0, still.width, still.height);
    } catch {
      return;
    }
    el.replaceWith(still);
    to[i] = still;
  });
  copy.querySelectorAll("iframe").forEach((frame) => {
    const box = document.createElement("div");
    box.className = frame.className;
    box.setAttribute("style", frame.getAttribute("style") ?? "");
    box.style.width = `${frame.offsetWidth}px`;
    box.style.height = `${frame.offsetHeight}px`;
    frame.replaceWith(box);
  });
  Object.assign(copy.style, {
    position: "absolute",
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    margin: "0",
  });
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");

  /** Puts the copy on screen (in `frame`, under the header) and finishes it there. */
  return function show(frame: HTMLElement) {
    frame.style.clipPath = `inset(${Math.max(0, headerBottom)}px 0 0 0)`;
    frame.append(copy);
    // Its motions going on from where they stand. A CSS animation the page had finished starts anew in the copy:
    // finished at once (it showed its first frame — a fade-in's nothing — a flash).
    const at = new Map<Element, number>(to.map((el, i) => [el, i]));
    for (const a of copy.getAnimations({ subtree: true })) {
      const effect = a.effect as KeyframeEffect | null;
      const i = effect?.target ? (at.get(effect.target) ?? -1) : -1;
      const was = motions.find(
        (m) =>
          m.i === i &&
          a instanceof CSSAnimation &&
          m.name === a.animationName &&
          m.pseudo === effect?.pseudoElement,
      );
      if (!was) {
        try {
          a.finish();
        } catch {
          a.pause();
          a.currentTime = 0; // (one that never ends was on the page: cannot happen)
        }
        continue;
      }
      a.currentTime = was.time;
      a.playbackRate = was.rate;
      if (was.paused) a.pause();
    }
    for (const m of motions) {
      if (m.name !== null) continue;
      try {
        const a = to[m.i].animate(m.keyframes, {
          ...m.timing,
          composite: m.composite,
          pseudoElement: m.pseudo ?? undefined,
        } as KeyframeAnimationOptions);
        a.currentTime = m.time;
        a.playbackRate = m.rate;
        if (m.paused) a.pause();
      } catch {
        // a motion the copy cannot take: it shows where the style puts it
      }
    }
    for (const { i, left, top } of scrolled) {
      to[i].scrollLeft = left;
      to[i].scrollTop = top;
    }
    // Stuck parts (a bar held under the header) where they were held.
    for (const { i, left, top } of stuck) {
      const r = to[i].getBoundingClientRect();
      const dx = left - r.left;
      const dy = top - r.top;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5)
        to[i].style.translate = `${dx}px ${dy}px`;
    }
  };
}

/** The look of what is pointed at, pressed or focused, taken over by the copy (copyOldPage). */
const LOOK = [
  "color",
  "background-color",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "outline-color",
  "outline-style",
  "outline-width",
  "outline-offset",
  "box-shadow",
  "text-decoration-line",
  "text-decoration-color",
  "opacity",
  "transform",
  "translate",
  "scale",
  "rotate",
  "filter",
] as const;

/** The longest the entrance waits for the new page's first screen of pictures to be drawable (ms). */
const PICTURES_MS = 250;

/**
 * The pictures the new page shows on its first screen, once it is in place, ready to be drawn (each `decode`d, a lazy
 * one asked for now): it rises whole, no picture coming in on the way. At most PICTURES_MS.
 */
function firstScreenPictures(): Promise<void> {
  const content = document.querySelector<HTMLElement>("[data-page-content]");
  if (!content) return Promise.resolve();
  const dy =
    parseFloat(getComputedStyle(content).translate.split(" ")[1] ?? "0") || 0;
  const waits = [...content.querySelectorAll("img")].flatMap((img) => {
    const r = img.getBoundingClientRect();
    if (!r.width || r.bottom - dy <= 0 || r.top - dy >= innerHeight) return [];
    if (img.loading === "lazy") img.loading = "eager";
    return [img.decode().catch(() => {})];
  });
  if (!waits.length) return Promise.resolve();
  return Promise.race([
    Promise.all(waits).then(() => {}),
    new Promise<void>((done) => setTimeout(done, PICTURES_MS)),
  ]);
}

/**
 * Over a held page change the header keeps its look (its ANIM-24 shadow: the page goes to its top under the old
 * page's copy) till the new page sets off (header-shadow.tsx listens).
 */
function holdHeader() {
  document.documentElement.dataset.pageHeld = "";
}
export const PAGE_SETTLED = "bbl:page-settled";
function settleHeader() {
  const root = document.documentElement;
  if (!("pageHeld" in root.dataset)) return;
  delete root.dataset.pageHeld;
  window.dispatchEvent(new Event(PAGE_SETTLED));
}

/** A frame this much later than the one before was a slow one (the browser drew the new page's first frame). */
const SLOW_FRAME_MS = 100;

/**
 * Runs the entrance (page-entrance.css has the motion; html[data-entering] is set): from its start, every part
 * together (the new page's rise and the old page's copy), on the second frame after the new page is in, or on the
 * third when the second came slow — the first frame of a new page can take long (Safari: about 170 ms on an iPhone),
 * and a rise started in it ran on unseen, then showed half-way (Bohoka 2026-12-14: „félúton … aztán hirtelen
 * ugrott”), and once its first screen's pictures are ready (firstScreenPictures). Till then everything waits at its
 * start (the old page on screen, as it was). It lets go two frames after
 * the 940 ms motion (the run rests in place till then: Safari runs it apart from the page, and a run that ended
 * there while the page was busy showed for a few frames where the page was last drawn). `done` runs once, when it
 * is over or stopped. Returns a stop.
 */
export function runEntrance(done: () => void): () => void {
  let frame = 0;
  let stopped = false;
  const root = document.documentElement;
  const end = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    delete root.dataset.entranceRun;
    settleHeader();
    done();
  };
  let ready = false;
  firstScreenPictures().then(() => (ready = true));
  const start = () => {
    settleHeader();
    const live = document
      .getAnimations()
      .find(
        (a): a is CSSAnimation =>
          a instanceof CSSAnimation && a.animationName === "bbl-page-entrance",
      );
    if (!live) return end();
    root.dataset.entranceRun = "";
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
    // Should no frame come (a hidden tab), the run's own end lets go.
    live.finished.then(end, end);
  };
  let frames = 0;
  let last = 0;
  const wait = (now: number) => {
    if (stopped) return;
    frames += 1;
    const onTime = now - last < SLOW_FRAME_MS;
    if (ready && (frames >= 3 || (frames === 2 && onTime))) return start();
    last = now;
    frame = requestAnimationFrame(wait);
  };
  frame = requestAnimationFrame(wait);
  return end;
}

/** Frames the old page's copy is on screen before the page goes to its top and the new page is asked for. */
const HOLD_FRAMES = 3;
/** A held page change that has not come by then is let go (the old page shows again). */
const HOLD_MS = 8000;

/** A page change held at its click (holdEntrance): the old page's copy on screen, the new page asked for. */
type Held = {
  path: string;
  frame: HTMLElement;
  /** The parts on screen, held to the screen again (page-change.ts). */
  release: () => void;
  stop: () => void;
  timer: number;
};
let held: Held | null = null;

/**
 * A plain click on a link to another page that opens with the entrance (page-change.ts): the click is held till the
 * old page's copy is on screen, drawn (it never shows late, over a new page already drawn: Bohoka's iPad videos
 * 2026-12-14); then the page goes to its top under it and the new page is asked for. Returns whether it held it.
 */
export function holdEntrance(
  e: MouseEvent,
  link: NonNullable<ReturnType<typeof pageLink>>,
): boolean {
  const { url } = link;
  if (
    !entranceRuns({
      from: shownPath ?? location.pathname,
      to: url.pathname,
      reduced: isMotionReduced(),
      handled: fresh(skipAt) || cardOpens(url.pathname),
      history: false,
    })
  )
    return false;
  if (held) {
    e.preventDefault(); // one page change at a time
    return true;
  }
  const content = document.querySelector<HTMLElement>("[data-page-content]");
  const frame = document.querySelector<HTMLElement>("[data-entrance-old]");
  if (!content || !frame) return false;
  const header = document.querySelector("[data-site-header]");
  let show: ReturnType<typeof copyOldPage>;
  try {
    show = copyOldPage(content, header?.getBoundingClientRect().bottom ?? 0);
  } catch {
    return false; // the router changes the page as usual
  }
  e.preventDefault();
  holdHeader();
  frame.dataset.holding = "";
  show(frame);
  const h: Held = {
    path: url.pathname,
    frame,
    release: () => {},
    stop: () => {},
    timer: 0,
  };
  held = h;
  h.stop = afterFrames(HOLD_FRAMES, () => {
    if (held !== h) return;
    h.release = toTopHeld();
    goTo(url.pathname + url.search + url.hash);
  });
  h.timer = window.setTimeout(() => dropHeld(h), HOLD_MS);
  return true;
}

/** The held page change did not come (or Back was pressed): the old page shows again. */
export function dropHeld(h: Held | null = held) {
  if (!h || held !== h) return;
  held = null;
  h.stop();
  clearTimeout(h.timer);
  h.frame.replaceChildren();
  h.frame.style.clipPath = "";
  delete h.frame.dataset.holding;
  h.release();
  settleHeader();
}

/**
 * The new page held for at its click is being put in: its copy is on screen already. Returns the release (the parts
 * set in the page for the jump to the top, held to the screen again when the entrance is over), or null.
 */
export function takeHeld(path: string): (() => void) | null {
  const h = held;
  if (!h || h.path !== path) return null;
  held = null;
  h.stop();
  clearTimeout(h.timer);
  return h.release;
}

/** Read and forget the notes (once per page change). */
export function takeNotes() {
  const notes = { skipped: fresh(skipAt), history: fresh(popAt) };
  skipAt = 0;
  popAt = 0;
  return notes;
}
