// The page entrance (Bohoka 2026-12-13, DEVIATIONS): when a new page opens, it rises in from the bottom of the
// screen, bounces off the header two or three times, each bounce smaller, and settles, filling the page.
// transform only (ANIMATIONS §1.3), 940 ms (under 1 s, §1.1), reduced motion: the page simply appears (§1.4).
// The header stays put (it lives in the layout, path A); only the content under it moves.
// Fluid (Bohoka 2026-12-14: „ne legyen szünet a gombnyomás és az animáció között … ne legyen töltés közte”): the
// old page stays on screen, exactly as it was (a still copy, copyOldPage), and the new page rises over it
// (page-entrance.tsx, page-entrance.css). entranceKeyframes below is the motion's reference (the CSS has its numbers).
// A page change from a link is held at its click till that copy is surely drawn; then the page goes to its top under
// it (smoothly on an iPhone or iPad) and the new page is asked for; on an iPhone or iPad it may come and rise while
// the page still glides (holdEntrance, glideUnder; page-change.ts says why).
//
// It does not run where a motion of its own already opens the page:
// - the phone / tablet menu (ANIM-03), which reveals the new page under its circles;
// - back and forward (as ANIM-08: no motion on history steps);
// - one checkout step to the next (ANIM-18);
// - a cake card opening its cake page (card-to-page.ts);
// - the first load of a visit, a reload, or the same page with another query or #hash.
import { cardOpens } from "./card-to-page";
import { copyOf, whenPicturesIn } from "./copy";
import {
  afterHold,
  fetchAhead,
  focusInPlace,
  forgetPlace,
  glideTo,
  goTo,
  goToTop,
  jumpsBlank,
  keepPlace,
  makeRoom,
  type pageLink,
  whenDrawn,
} from "./page-change";
import type { RevealPart } from "./page-reveal";
import { isMotionReduced } from "./reduced-motion";
import { CANCEL_EASING, CANCEL_MS } from "./scale-rows";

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
  // (its pictures drawn from its first frame, as on the page: copy.ts)
  const copy = copyOf(content);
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
  // The pictures the visitor sees (drawn, on screen under the header): the copy is seen once it can draw them (hold).
  const seen: number[] = [];
  from.forEach((el, i) => {
    if (!(el instanceof HTMLImageElement) || !el.complete || !el.naturalWidth)
      return;
    if (hide && (el === hide || hide.contains(el))) return;
    const r = el.getBoundingClientRect();
    if (
      r.width > 0 &&
      r.height > 0 &&
      r.bottom > headerBottom &&
      r.top < innerHeight &&
      r.right > 0 &&
      r.left < innerWidth
    )
      seen.push(i);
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
    if (el instanceof HTMLInputElement && was instanceof HTMLInputElement) {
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

  /**
   * Puts the copy on screen (in `frame`, under the header) and finishes it there. Returns the copy, and the pictures
   * the visitor sees that it cannot draw yet (copy.ts).
   */
  return function show(frame: HTMLElement): {
    copy: HTMLElement;
    coming: HTMLImageElement[];
  } {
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
    // A pressable caught growing, pressed or grown under the pointer (ANIM-07, marked data-raised) plays its motion to
    // the end and then goes back to rest: nothing points at the copy, so it never stays grown while the new page comes
    // (Bohoka 2026-12-16: „soha ne fagyjon be”).
    for (const el of copy.querySelectorAll<HTMLElement>("[data-raised]"))
      toRest(el);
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
    const coming = seen
      .map((i) => to[i])
      .filter(
        (el): el is HTMLImageElement =>
          el instanceof HTMLImageElement && !el.complete,
      );
    return { copy, coming };
  };
}

/** A pressable in the old page's copy: once its own motions are over, back to its resting size (copyOldPage). */
function toRest(el: HTMLElement) {
  const settle = () => {
    if (!el.isConnected) return;
    const from = getComputedStyle(el).transform;
    const rest = () => {
      for (const a of el.getAnimations()) a.cancel();
      el.style.transform = "";
    };
    if (from === "none" || from === "matrix(1, 0, 0, 1, 0, 0)") return rest();
    if (isMotionReduced()) return rest();
    for (const a of el.getAnimations()) a.cancel();
    el.style.transform = from;
    el.animate([{ transform: from }, { transform: "none" }], {
      duration: CANCEL_MS,
      easing: CANCEL_EASING,
      fill: "forwards",
    });
  };
  const going = el.getAnimations().filter((a) => a.playState === "running");
  if (!going.length) return settle();
  void Promise.all(going.map((a) => a.finished)).then(settle, () => {});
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

/**
 * The longest a page change waits for pictures to be drawable (ms): the old page's copy for the ones it shows (hold),
 * the new page for its first screen's (firstScreenPictures).
 */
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
  // (once the page is at its top, should it still glide there: glideUnder)
  if (glide) return afterGlide(settleHeader);
  const root = document.documentElement;
  if (!("pageHeld" in root.dataset)) return;
  delete root.dataset.pageHeld;
  window.dispatchEvent(new Event(PAGE_SETTLED));
}

/**
 * The page gliding to its top under the old page's copy (iPhone, iPad) while the new page is on its way (glideUnder):
 * `unroom` lets the page's room go (page-change.ts makeRoom), `unstick` the new page from under the header (set once
 * it has come: stickUnderHeader), `then` what waits for the page to be at its top.
 */
type Glide = {
  stop: () => void;
  unroom: () => void;
  unstick: (() => void) | null;
  then: (() => void)[];
};
let glide: Glide | null = null;

/**
 * On an iPhone or iPad, from a page scrolled down: the page sets off for its top under the copy (glideTo, about
 * 0.3 s) and the new page may come before it is there. Keeps room below the page till then (it never gets too short
 * for where it is) and returns true; else (anywhere else, or the page at its top or scrolled sideways) false, and
 * nothing has changed.
 */
function glideUnder(content: HTMLElement): boolean {
  const page = content.parentElement;
  if (!page || !jumpsBlank() || scrollX !== 0 || scrollY < 1) return false;
  // (the browser keeps no part of the page in its place meanwhile: page-entrance.css)
  document.documentElement.dataset.pageGlide = "";
  const g: Glide = {
    stop: () => {},
    unroom: makeRoom(page),
    unstick: null,
    then: [],
  };
  glide = g;
  g.stop = glideTo(() => glideOver(g));
  return true;
}

/**
 * The page is at its top (or its glide is stopped: `stop`): the new page is let go from under the header — at the
 * top it is where it shows — the room goes, then what waited for it.
 */
function glideOver(g: Glide, stop = false) {
  if (glide !== g) return;
  glide = null;
  if (stop) g.stop();
  g.unstick?.();
  g.unroom();
  delete document.documentElement.dataset.pageGlide;
  for (const fn of g.then) fn();
}

/** Stops the glide where the page has got to, everything it held let go (another page was put in, or Back). */
export function endGlide() {
  if (glide) glideOver(glide, true);
}

/** Runs `fn` once the page is at its top (now, when it does not glide). */
function afterGlide(fn: () => void) {
  if (glide) glide.then.push(fn);
  else fn();
}

const STUCK = ["position", "top", "min-height"] as const;

/**
 * The new page has come while the page glides to its top (page-entrance.tsx): it is held right under the header
 * (`headerBottom`), where it shows at the top, while the page glides on under it — sticky, so Safari holds it there
 * itself, as it holds the header — and rises from there; it fills the screen under the header as it would at the
 * top (the room below the page is no part of it). Let go once the page is at its top (glideOver).
 */
export function stickUnderHeader(content: HTMLElement, headerBottom: number) {
  const g = glide;
  if (!g || g.unstick) return;
  const s = content.style;
  const saved = STUCK.map((p) => s.getPropertyValue(p));
  s.setProperty("position", "sticky");
  s.setProperty("top", `${headerBottom}px`);
  s.setProperty("min-height", `calc(100dvh - ${headerBottom}px)`);
  g.unstick = () =>
    STUCK.forEach((p, i) => {
      if (saved[i]) s.setProperty(p, saved[i]);
      else s.removeProperty(p);
    });
}

/** Whether the page glides to its top with the new page on its way (glideUnder). */
export function gliding() {
  return glide !== null;
}

/** The release of focusInPlace over the page change on its way (holdFocus), till it is over (pageChangeOver). */
let unfocus: (() => void) | null = null;

/** From now till the page change is over, nothing the new page focuses scrolls the page (page-change.ts). */
export function holdFocus() {
  unfocus ??= focusInPlace();
}

/** A frame this much later than the one before was a slow one (the browser drew the new page's first frame). */
const SLOW_FRAME_MS = 100;

/**
 * Runs the entrance (page-entrance.css has the motion; html[data-entering] is set): from its start, every part
 * together (the new page's rise and the old page's copy), once the new page has had three frames (it is put on
 * screen below it, out of sight, and drawn a frame or more later: page-change.ts) and the last of them came on time
 * — the first frame of a new page can take long (Safari: about 170 ms on an iPhone), and a rise started in it ran on
 * unseen, then showed half-way (Bohoka 2026-12-14: „félúton … aztán hirtelen ugrott”) — and once its first screen's
 * pictures are ready (firstScreenPictures). Till then everything waits at its start (the old page on screen, as it
 * was). It lets go two frames after the motion (940 ms; 998 on an iPhone or iPad; the run rests in place till then: Safari runs it apart from
 * the page, and a run that ended there while the page was busy showed for a few frames where the page was last
 * drawn). `done` runs once, when it is over or stopped. Returns a stop.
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
          a instanceof CSSAnimation &&
          /^bbl-page-entrance(-lead)?$/.test(a.animationName),
      );
    if (!live) return end();
    root.dataset.entranceRun = "";
    // (the motion is the run's first half: 940 ms, or 998 with the iPhone's lead, page-entrance.css)
    const motion =
      Number(live.effect?.getComputedTiming().duration) / 2 || ENTRANCE_MS;
    const watch = () => {
      frame = requestAnimationFrame(() => {
        if (live.playState === "idle") return end();
        if (Number(live.currentTime ?? 0) < motion) return watch();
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
    if (ready && frames >= 3 && (onTime || frames >= 6)) return start();
    last = now;
    frame = requestAnimationFrame(wait);
  };
  frame = requestAnimationFrame(wait);
  return end;
}

/**
 * The new page is in place under the old page's copy, but does not rise (cannot happen: a page change is held only
 * when it opens with the entrance): the copy goes once the new page is surely drawn. Returns a stop (it goes then).
 */
export function uncoverPage(frame: HTMLElement): () => void {
  let over = false;
  const finish = () => {
    if (over) return;
    over = true;
    cancel();
    frame.replaceChildren();
    frame.style.clipPath = "";
    settleHeader();
    pageChangeOver();
  };
  const cancel = afterHold(finish);
  return finish;
}

/** A held page change whose new page has not come this long after it was asked for is let go (ms). */
const GIVE_UP_MS = 8000;

/** A page change held at its click (holdEntrance): the old page's copy on screen, then the new page asked for. */
type Held = {
  /** The new page's path. */
  to: string;
  frame: HTMLElement;
  copy: HTMLElement;
  /** Where the page was scrolled at the click. */
  x: number;
  y: number;
  /** The page has set off for its top under the copy. */
  moved: boolean;
  /** The page is at its top under the copy and the new page has been asked for. */
  asked: boolean;
  stop: () => void;
  timer: number;
};
let held: Held | null = null;

/** A page change clicked while another one is on its way or opening: it follows once that one is over. */
let next: (() => void) | null = null;

/** The path of a held page change let go before its page came (dropHeld): should that page come after all, it opens
 * at its top (lateToTop). */
let late: string | null = null;

/** Whether a page change is on its way or opening (the old page's copy on screen, or the page still on its way up). */
function changing() {
  return (
    held !== null ||
    glide !== null ||
    document.documentElement.dataset.entering !== undefined ||
    document.querySelector("[data-entrance-old] > *") !== null
  );
}

/**
 * The whole new page loads while a page change is on its way or opening here (page-reveal.ts): it opens with the rise
 * too. (The address may already be the new page's then: the router puts it in before it finds it must load the whole
 * page.)
 */
export function riseReveal(): RevealPart | null {
  return changing() ? { kind: "rise" } : null;
}

/**
 * The page change is over (its copy gone, the page at its top): focus scrolls the page again as usual, and the one
 * clicked meanwhile, if any, goes now.
 */
export function pageChangeOver() {
  if (glide) return afterGlide(pageChangeOver);
  unfocus?.();
  unfocus = null;
  const go = next;
  next = null;
  if (go) setTimeout(go, 0); // after the work that ended this one
}

/** Whether a page change from here to `path` opens with the entrance. */
function entersTo(path: string) {
  return entranceRuns({
    from: shownPath ?? location.pathname,
    to: path,
    reduced: isMotionReduced(),
    handled: fresh(skipAt) || cardOpens(path),
    history: false,
  });
}

/**
 * Holds a page change: the old page's copy goes on screen, exactly over the old page (Safari may draw it a frame or
 * more later: the old page under it looks the same), seen once the pictures it shows are in (copy.ts; PICTURES_MS at
 * the most). Once it is surely drawn (page-change.ts whenDrawn) the page goes
 * to its top under it (glideTo: smoothly on an iPhone or iPad; the header, the copy and the bars held to the screen
 * stay exactly as they are) and `go` asks for the new page (at `to`): as the page sets off on an iPhone or iPad
 * scrolled down (the new page then rises as the page glides on: glideUnder), else once it is there (at once
 * elsewhere). From the click on, nothing the new page focuses scrolls the page (holdFocus). Returns whether it held it
 * (else nothing has changed).
 */
function hold(to: string, go: () => void): boolean {
  const content = document.querySelector<HTMLElement>("[data-page-content]");
  const frame = document.querySelector<HTMLElement>("[data-entrance-old]");
  if (!content || !frame) return false;
  const header = document.querySelector("[data-site-header]");
  let show: ReturnType<typeof copyOldPage>;
  try {
    show = copyOldPage(content, header?.getBoundingClientRect().bottom ?? 0);
  } catch {
    return false;
  }
  holdHeader();
  holdFocus();
  const { copy, coming } = show(frame);
  const h: Held = {
    to,
    frame,
    copy,
    x: scrollX,
    y: scrollY,
    moved: false,
    asked: false,
    stop: () => {},
    timer: 0,
  };
  held = h;
  const seen = () => {
    if (held !== h) return;
    frame.style.opacity = "";
    h.stop = whenDrawn(() => {
      if (held !== h) return;
      keepPlace(); // Back shows this page where it is now
      h.moved = true;
      const ask = () => {
        if (held !== h) return;
        h.stop = () => {};
        h.asked = true;
        go();
        h.timer = window.setTimeout(() => dropHeld(h), GIVE_UP_MS);
      };
      if (glideUnder(content)) ask();
      else h.stop = glideTo(ask);
    });
  };
  // A picture the visitor sees that the copy cannot draw yet (copy.ts): the copy stays unseen till it can — the page
  // under it looks just the same, and nothing moves meanwhile — PICTURES_MS at the most.
  if (!coming.length) seen();
  else {
    frame.style.opacity = "0";
    h.stop = whenPicturesIn(coming, seen, PICTURES_MS);
  }
  return true;
}

/**
 * A plain click on a link to another page that opens with the entrance (motion-root.tsx): held (above). A click while
 * another page change is on its way or opening follows it, once it is over (a click is never lost). Returns whether
 * it took the click (else the router changes the page as usual).
 */
export function holdEntrance(
  e: MouseEvent,
  link: NonNullable<ReturnType<typeof pageLink>>,
): boolean {
  const { url } = link;
  if (!entersTo(url.pathname)) return false;
  const href = url.pathname + url.search + url.hash;
  // Fetched while the page goes to its top under the copy: the new page can rise once it is there.
  fetchAhead(href);
  if (changing()) {
    e.preventDefault();
    next = () => {
      if (location.pathname === url.pathname) return; // there already
      if (
        entersTo(url.pathname) &&
        !changing() &&
        hold(url.pathname, () => goTo(href))
      )
        return;
      goTo(href, false, true);
    };
    return true;
  }
  if (!hold(url.pathname, () => goTo(href))) return false;
  e.preventDefault();
  return true;
}

type AppRouter = {
  push: (href: string, options?: { scroll?: boolean }) => void;
  replace: (href: string, options?: { scroll?: boolean }) => void;
};

/**
 * A page change a script makes (the payment's confirmation, say), with the router it would use: held like a link's
 * when it opens with the entrance (holdEntrance), else straight away as usual.
 */
export function changePage(router: AppRouter, href: string, replace = false) {
  const url = new URL(href, location.href);
  const to = url.pathname + url.search + url.hash;
  const taken =
    document.visibilityState === "visible" &&
    url.pathname !== location.pathname &&
    entersTo(url.pathname) &&
    !changing() &&
    hold(url.pathname, () =>
      replace
        ? router.replace(to, { scroll: false })
        : router.push(to, { scroll: false }),
    );
  if (taken) {
    fetchAhead(to); // (as a link's, above)
    return;
  }
  if (replace) router.replace(href);
  else router.push(href);
}

/**
 * The held page change did not come: the old page goes back to where it was under the copy (as it went to its top:
 * glideTo), and once it is drawn there again the copy goes (should the new page come after all, it opens at its top:
 * lateToTop). `back`: Back or Forward was pressed instead, or another page was put in (the router then never puts
 * this one in); the page it opens shows (its own scroll), then the copy goes.
 */
export function dropHeld(h: Held | null = held, back = false) {
  if (!h || held !== h) return;
  held = null;
  h.stop();
  clearTimeout(h.timer);
  endGlide(); // (its glide to the top, should it still be on its way: stopped where it is)
  const clear = () => {
    h.copy.remove();
    h.frame.style.opacity = ""; // (let go while it waited for its pictures: hold)
    if (!h.frame.childElementCount) h.frame.style.clipPath = "";
    settleHeader();
    pageChangeOver();
  };
  if (!h.moved) return clear(); // the page has not moved: it looks just like the copy
  if (back) {
    afterHold(clear);
    return;
  }
  forgetPlace();
  if (h.asked) late = h.to;
  glideTo(() => afterHold(clear), h.x, h.y);
}

/**
 * The page came back from the browser's memory (Back, Forward) with a page change still held on it: the whole new
 * page had loaded instead (page-reveal.ts). It shows as it was left, where it was (its copy, which looks just the
 * same, goes); nothing clicked meanwhile follows.
 */
export function heldCameBack() {
  const h = held;
  if (!h) return;
  held = null;
  next = null;
  h.stop();
  clearTimeout(h.timer);
  endGlide();
  goToTop(h.x, h.y);
  forgetPlace();
  h.copy.remove();
  h.frame.style.opacity = "";
  if (!h.frame.childElementCount) h.frame.style.clipPath = "";
  settleHeader();
  pageChangeOver();
}

/**
 * A new page is shown (page-entrance.tsx; `placed`: Back or Forward has put it where it was left). The page of a held
 * change let go that comes after all opens at its top (the router was asked to leave the scroll as it is, and the old
 * page has gone back to where it was since).
 */
export function lateToTop(path: string, placed: boolean) {
  if (late === path && !placed) goToTop();
  late = null;
}

/**
 * A new page is being put in (page-entrance.tsx). Whether it is the one asked for after a hold (or where the server
 * sent that one on to): its copy is on screen and the page at its top already, or on its way there (glideUnder). A
 * new page put in before the hold asked for its own lets the hold go (that page shows as it comes).
 */
export function takeHeld(): boolean {
  const h = held;
  if (!h) return false;
  if (!h.asked) {
    dropHeld(h, true);
    return false;
  }
  held = null;
  h.stop();
  clearTimeout(h.timer);
  return true;
}

/** Read and forget the notes (once per page change). */
export function takeNotes() {
  const notes = { skipped: fresh(skipAt), history: fresh(popAt) };
  skipAt = 0;
  popAt = 0;
  return notes;
}
