// The cake page opens out of the cake card (Bohoka 2026-12-11, DEVIATIONS 10.D1): the card's picture grows into the
// cake page's main picture.
// Fluid from the tap (Bohoka 2026-12-14: „teljesen egyenletes és fluid … 0 elakadás, 0 töltés, 0 ugrálás”, it may
// take a little longer): the picture leaves the card the moment it is tapped, never waiting for the new page to
// arrive. It heads for the place the cake page's picture will be (where it was last time, or the drawn layout's
// estimate), while the old page fades to white around it; once the cake page is in, the motion bends, without a
// break in its speed, onto the picture's exact place and the page comes up around it; the real picture takes over
// when it stands there, drawn. The picture changes its crop on the way (the card's square to the page's portrait)
// without being stretched. transform and opacity (the corners: border-radius, ANIMATIONS §1.3 exception as before),
// 900 ms (under 1 s, §1.1); reduced motion: the page simply appears (§1.4).
// The page change itself waits under the white (page-change.ts; Bohoka's iPad video 2026-12-14 18:30: the cake page
// showed for a moment before the old page came back over it): the click is held till the white has covered the old
// page; then the page goes to its top under it and the cake page is put in, unseen, and comes up around the picture.
import { copyOf } from "./copy";
import {
  afterFrames,
  forgetPlace,
  goTo,
  keepPlace,
  putInPlace,
  toTopHeld,
  type pageLink,
} from "./page-change";
import { revealClock, type RevealPart, type RevealPhoto } from "./page-reveal";
import { isMotionReduced } from "./reduced-motion";

/** The way from the card to the cake page's picture, from the tap (ms). */
export const CARD_TO_PAGE_MS = 900;
/** The old page fades to white in this time, from the tap; then the cake page is put in under the white. */
const OLD_OUT_MS = 320;
/** The cake page comes up in this time, once it is in (and the old page gone). */
const PAGE_IN_MS = 380;
/** The last stretch of the way is never shorter than this, however late the page comes. */
const MIN_BEND_MS = 360;
/** The picture hands over to the real one in this time. */
const HAND_OVER_MS = 140;
/** A page that has not come by then is not waited for: the motion clears away. */
const STALE_MS = 4000;
/** The motion's frames, per second (sampled; the browser runs them apart from the page). */
const RATE = 120;

export type Box = { left: number; top: number; width: number; height: number };
/** Everything that changes on the way. Corners: top left, top right, bottom right, bottom left (px on screen). */
export type Pose = Box & { fx: number; fy: number; radii: number[] };

/** Leaves at once, gently, and settles softly: a cubic Bézier through (0,0) (x1,y1) (x2,y2) (1,1). */
export function bezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, t: number) =>
    3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (at(x1, x2, mid) < x) lo = mid;
      else hi = mid;
    }
    return at(y1, y2, (lo + hi) / 2);
  };
}
const EASE = bezier(0.32, 0.12, 0.08, 1);

const POSE_KEYS = ["left", "top", "width", "height", "fx", "fy"] as const;
const toList = (p: Pose) => [...POSE_KEYS.map((k) => p[k]), ...p.radii];
const fromList = (v: number[]): Pose => ({
  left: v[0],
  top: v[1],
  width: Math.max(1, v[2]),
  height: Math.max(1, v[3]),
  fx: v[4],
  fy: v[5],
  radii: v.slice(6, 10).map((r) => Math.max(0, r)),
});

/** A way: the pose at any time (ms from the tap). */
export type Path = { at: (t: number) => Pose; end: number };

/** From `a` to `b` in `ms`, on the motion's curve. */
export function straightPath(a: Pose, b: Pose, ms: number): Path {
  const va = toList(a);
  const vb = toList(b);
  return {
    end: ms,
    at: (t) => {
      const u = EASE(t / ms);
      return fromList(va.map((x, i) => x + (vb[i] - x) * u));
    },
  };
}

/**
 * The way so far until `t1`, then on to `goal`, arriving at `end` at rest: each value leaves `t1` exactly where and
 * as fast as it was going (a cubic Hermite curve), so the change of goal shows no break.
 */
export function bend(path: Path, t1: number, goal: Pose, end: number): Path {
  const p1 = toList(path.at(t1));
  const h = 0.5;
  const before = toList(path.at(Math.max(0, t1 - h)));
  const after = toList(path.at(t1 + h));
  const span = Math.max(1, end - t1);
  // Speed per ms, then per the remaining span.
  const v = after.map(
    (x, i) => ((x - before[i]) / (t1 + h - Math.max(0, t1 - h))) * span,
  );
  const g = toList(goal);
  return {
    end,
    at: (t) => {
      if (t <= t1) return path.at(t);
      const s = Math.min(1, (t - t1) / span);
      const h00 = 2 * s ** 3 - 3 * s ** 2 + 1;
      const h10 = s ** 3 - 2 * s ** 2 + s;
      const h01 = -2 * s ** 3 + 3 * s ** 2;
      return fromList(p1.map((x, i) => h00 * x + h10 * v[i] + h01 * g[i]));
    },
  };
}

/**
 * Where a picture of `aspect` (width / height) stands when it covers `box`, placed at the focal point (fx, fy) as
 * object-fit: cover and object-position do.
 */
export function cover(box: Box, aspect: number, fx: number, fy: number) {
  const width = Math.max(box.width, box.height * aspect);
  const height = width / aspect;
  return {
    left: box.left + (box.width - width) * fx,
    top: box.top + (box.height - height) * fy,
    width,
    height,
  };
}

/**
 * The cake page picture's place in the drawn layout (measured at these screen sizes, the page at its top), for the
 * first card opened in a visit; later ones go where the picture last was. Never exact: the way bends onto the real
 * place once the page is in.
 */
const DRAWN: readonly (readonly [
  number,
  number,
  number,
  number,
  number,
  number,
])[] = [
  // [screen width, height, left, top, width, height] — measured 2026-12-16: no stepper over the cake page, the
  // picture square on the tablet and desktop (Bohoka 2026-12-16).
  [402, 874, 9, 99, 384, 471],
  [768, 1024, 40, 120, 688, 688],
  [820, 1180, 40, 123, 740, 740],
  [1024, 768, 204, 135, 617, 617],
  [1024, 1366, 40, 135, 944, 944],
  [1180, 820, 28, 136, 516, 516],
  [1280, 800, 30, 141, 560, 560],
  [1440, 900, 34, 149, 630, 630],
  [1920, 1080, 60, 173, 811, 811],
];
const band = (w: number) => (w < 768 ? 0 : w < 1120 ? 1 : 2);

/** Where the cake page's picture will be, for a screen of `vw` × `vh`. Pure. */
export function estimatePicture(vw: number, vh: number): Box {
  const near = DRAWN.filter(([w]) => band(w) === band(vw)).sort(
    (a, b) =>
      Math.abs(a[0] - vw) +
      Math.abs(a[1] - vh) -
      (Math.abs(b[0] - vw) + Math.abs(b[1] - vh)),
  )[0];
  const [w, h, left, top, width, height] = near;
  if (band(vw) === 0) {
    // The phone's swipe row: the drawn 384 × 471 picture, measured on the screen's width.
    const k = vw / w;
    return { left: left * k, top, width: width * k, height: height * k };
  }
  const k = Math.min(vw / w, vh / h);
  return {
    left: (vw - width * k) / 2 - ((w - width) / 2 - left) * k,
    top: top * (vh / h),
    width: width * k,
    height: height * k,
  };
}

/** Whether two boxes are the same on screen (to half a pixel). */
export function sameBox(a: Box, b: Box) {
  return (
    Math.abs(a.left - b.left) <= 0.5 &&
    Math.abs(a.top - b.top) <= 0.5 &&
    Math.abs(a.width - b.width) <= 0.5 &&
    Math.abs(a.height - b.height) <= 0.5
  );
}

/** Where the cake page's picture was last seen (page at its top), and on which screen. */
let seen: { vw: number; vh: number; box: Box } | null = null;

/** The cake page notes where its picture is (it is shown at its top: as the next card will open it). */
export function notePicture(target: HTMLElement | null) {
  if (!target || scrollY !== 0) return;
  const r = target.getBoundingClientRect();
  if (!r.width || !r.height) return;
  seen = {
    vw: innerWidth,
    vh: innerHeight,
    box: { left: r.left, top: r.top, width: r.width, height: r.height },
  };
}

function expectedPicture(): Box {
  if (seen && seen.vw === innerWidth && seen.vh === innerHeight)
    return seen.box;
  return estimatePicture(innerWidth, innerHeight);
}

let warmed = false;
/**
 * Loads and sets up the cake page's code ahead of the tap (with a card on the page: once the page is idle, or when a
 * cursor or finger reaches a card), so opening a card has nothing left to prepare.
 */
export function warmCakePage(e?: Event) {
  if (warmed) return;
  const t = e?.target as Element | null | undefined;
  if (
    e
      ? !t?.closest?.("[data-cake-card]")
      : !document.querySelector("[data-cake-card]")
  )
    return;
  warmed = true;
  import("@/components/cake-page/cake-page").catch(() => {
    warmed = false;
  });
}

const px = (v: string) => parseFloat(v) || 0;
const radiiOf = (s: CSSStyleDeclaration) => [
  px(s.borderTopLeftRadius),
  px(s.borderTopRightRadius),
  px(s.borderBottomRightRadius),
  px(s.borderBottomLeftRadius),
];
const focalOf = (img: HTMLElement | null) => {
  const [x, y] = (img ? getComputedStyle(img).objectPosition : "50% 50%")
    .split(" ")
    .map((v) => (v.endsWith("%") ? px(v) / 100 : 0.5));
  return { fx: x ?? 0.5, fy: y ?? 0.5 };
};

/** One card opening its cake page. */
type Flight = {
  path: string;
  /** The address the card opens (path, query). */
  href: string;
  at: number;
  way: Path;
  layer: HTMLElement;
  veil: HTMLElement;
  fly: HTMLElement;
  moves: Animation[];
  /** The white coming up over the old page (its own clock: it starts with the way). */
  oldOut: Animation;
  /** The card's picture (hidden on the old page while its copy travels). */
  media: HTMLElement;
  /** Whether the cake page has been asked for (the white is whole). */
  asked: boolean;
  /** The parts on screen, held to the screen again (page-change.ts). */
  release: () => void;
  /** The fly's own size (its box at the end of the first way), the picture's base size and its shape. */
  size: { width: number; height: number };
  base: { width: number; height: number };
  aspect: number;
  target: HTMLElement | null;
  /** When the cake page's picture was first there, and when the way was bent onto it. */
  seenAt: number;
  ready: boolean;
  goal: Box | null;
  frame: number;
  /** Over (or handing over). */
  done: boolean;
  /** Back or Forward during the way: the motion clears away. */
  onPop: () => void;
  /** Cleared away. */
  over: boolean;
};

let flight: Flight | null = null;

/** Whether the page at `path` is opening out of a card now (so nothing else opens it). */
export function cardOpens(path: string) {
  return (
    !!flight &&
    !flight.done &&
    flight.path === path &&
    performance.now() - flight.at <= STALE_MS
  );
}

/** The fly's three moving parts at one pose: the box, the picture in it, the box's corners. */
function frameOf(f: Pick<Flight, "size" | "base" | "aspect">, p: Pose) {
  const kx = p.width / f.size.width;
  const ky = p.height / f.size.height;
  const pic = cover(p, f.aspect, p.fx, p.fy);
  const lx = (pic.left - p.left) / kx;
  const ly = (pic.top - p.top) / ky;
  const sx = pic.width / kx / f.base.width;
  const sy = pic.height / ky / f.base.height;
  const r = p.radii;
  const n = (v: number) => v.toFixed(3);
  return {
    box: `translate(${n(p.left)}px, ${n(p.top)}px) scale(${n(kx)}, ${n(ky)})`,
    picture: `translate(${n(lx)}px, ${n(ly)}px) scale(${n(sx)}, ${n(sy)})`,
    // Corners drawn in the box's own (scaled) space, so they are round on screen.
    corners: `${r.map((v) => `${n(v / kx)}px`).join(" ")} / ${r.map((v) => `${n(v / ky)}px`).join(" ")}`,
  };
}

/** The keyframes of the whole way, from the tap to its end. */
function keyframesOf(f: Flight) {
  const steps = Math.max(2, Math.ceil((f.way.end / 1000) * RATE));
  const box: Keyframe[] = [];
  const picture: Keyframe[] = [];
  const corners: Keyframe[] = [];
  for (let i = 0; i <= steps; i++) {
    const offset = i / steps;
    const k = frameOf(f, f.way.at(offset * f.way.end));
    box.push({ offset, transform: k.box });
    picture.push({ offset, transform: k.picture });
    corners.push({ offset, borderRadius: k.corners });
  }
  return [box, picture, corners];
}

/** Puts the whole way into the running moves (their time goes on unchanged). */
function playWay(f: Flight) {
  const frames = keyframesOf(f);
  f.moves.forEach((m, i) => {
    (m.effect as KeyframeEffect).setKeyframes(frames[i]);
    m.effect?.updateTiming({ duration: f.way.end });
  });
}

/** Ends the motion: the fly and the white go, the real picture shows. `fade`: let the fly fade first. */
function finish(f: Flight, fade: boolean) {
  if (f.over) return;
  f.over = true;
  cancelAnimationFrame(f.frame);
  removeEventListener("popstate", f.onPop);
  f.done = true;
  f.release();
  f.media.style.visibility = ""; // the card, as it was (Back shows it again)
  if (f.target) f.target.style.opacity = "";
  if (flight === f) flight = null;
  // The next card goes straight to where this picture stood.
  if (f.goal && f.ready && scrollY === 0)
    seen = { vw: innerWidth, vh: innerHeight, box: f.goal };
  if (!fade) {
    f.layer.remove();
    return;
  }
  // The real picture is drawn under the fly first (two frames: Safari draws a picture that was see-through only
  // once it shows), then the fly fades off it.
  const shown = f.target;
  requestAnimationFrame(() =>
    (shown ? drawn(shown) : Promise.resolve()).then(() =>
      requestAnimationFrame(() => {
        // The same photo, in the same place: the real one simply stands in (a fade would show two drawings of it).
        const mine = f.fly.querySelector("img")?.currentSrc;
        const theirs = shown?.querySelector("img")?.currentSrc;
        if (mine && mine === theirs) return f.layer.remove();
        const out = f.layer.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: HAND_OVER_MS,
          easing: "linear",
          fill: "forwards",
        });
        out.finished.then(
          () => f.layer.remove(),
          () => f.layer.remove(),
        );
      }),
    ),
  );
}

/** Whether the real picture is drawn (a photo decoded), so it can take over without a blank frame. */
function drawn(target: HTMLElement) {
  const img = target.querySelector("img");
  if (!img) return Promise.resolve();
  const ready = img.complete
    ? Promise.resolve()
    : new Promise<void>((done) => {
        img.addEventListener("load", () => done(), { once: true });
        img.addEventListener("error", () => done(), { once: true });
      });
  return ready.then(() => img.decode().catch(() => {}));
}

/** Every frame of a flight: watches for the cake page, bends the way onto its picture, hands over at the end. */
function watch(f: Flight) {
  f.frame = requestAnimationFrame(() => {
    if (f.done) return;
    const now = performance.now();
    const t = now - f.at;
    const target = f.target?.isConnected ? f.target : null;
    if (!target) {
      // The page never came, or the visitor went elsewhere: the motion clears away.
      if (t > STALE_MS || (f.ready && location.pathname !== f.path)) {
        if (f.asked) forgetPlace(); // (the page shown keeps its scroll as usual)
        return finish(f, true);
      }
      return watch(f);
    }
    if (!f.seenAt) f.seenAt = now;
    const r = target.getBoundingClientRect();
    // The layer's own place (set in the page for the jump to the top, it moves with the page).
    const o = f.layer.getBoundingClientRect();
    // From the second frame with the page in (it has been drawn once, and put at its scroll position).
    if (now - f.seenAt > 20 && r.width && r.height) {
      const goal = {
        left: r.left - o.left,
        top: r.top - o.top,
        width: r.width,
        height: r.height,
      };
      const elapsed = Number(f.moves[0].currentTime ?? t);
      // A new goal: the page's picture is not where the way leads (the first card of a visit, a page laid out
      // differently, the page scrolled). The way it was on needs no change.
      if (!sameBox(goal, f.goal ?? f.way.at(f.way.end))) {
        const radii = radiiOf(getComputedStyle(target));
        const { fx, fy } = focalOf(target.querySelector("img"));
        const to = { ...goal, fx, fy, radii };
        if (elapsed < f.way.end) {
          f.way = bend(
            f.way,
            elapsed,
            to,
            Math.max(f.way.end, elapsed + MIN_BEND_MS),
          );
        } else {
          // Already standing: a short last move onto it.
          const from = f.way.at(f.way.end);
          const rest = straightPath(from, to, MIN_BEND_MS);
          f.way = {
            end: elapsed + MIN_BEND_MS,
            at: (x) => (x <= elapsed ? from : rest.at(x - elapsed)),
          };
        }
        playWay(f);
      }
      f.goal = goal;
      if (!f.ready) {
        f.ready = true;
        f.layer.style.pointerEvents = "none"; // the cake page is there to use
        // The cake page comes up around the picture (the old page went under the white before it was put in).
        f.veil.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: PAGE_IN_MS,
          easing: "cubic-bezier(0.33, 0, 0.2, 1)",
          fill: "forwards",
        });
      }
      if (elapsed >= f.way.end) {
        f.done = true; // handing over: no more watching
        cancelAnimationFrame(f.frame);
        drawn(target).then(() => finish(f, true));
        return;
      }
    }
    watch(f);
  });
}

/** Whether a card's picture is on its way and the cake page not yet in (the page under the white is not to use). */
export function cardHolding() {
  return !!flight && !flight.over && !flight.ready;
}

/**
 * A plain click on a cake card's link (page-change.ts pageLink): the picture's way out of the card starts at once,
 * the page change is held till the white has covered the old page (the page it opens comes after: landCardOpen).
 * Returns whether it took the click.
 */
export function openCard(
  e: MouseEvent,
  link: NonNullable<ReturnType<typeof pageLink>>,
): boolean {
  const card = link.a.closest<HTMLElement>("[data-cake-card]");
  const media = card?.querySelector<HTMLElement>("[data-media]");
  const path = link.url.pathname;
  if (!card || !media || isMotionReduced() || !path.startsWith("/cakes/"))
    return false;
  if (flight) finish(flight, false);
  try {
    flight = takeOff(path, link.url.pathname + link.url.search, card, media);
  } catch {
    flight = null;
    return false; // the router changes the page as usual
  }
  e.preventDefault();
  return true;
}

function takeOff(
  path: string,
  href: string,
  card: HTMLElement,
  media: HTMLElement,
): Flight {
  const r = media.getBoundingClientRect();
  const img = media.querySelector("img");
  const photo = img && img.complete && img.naturalWidth ? img : null;
  const aspect = photo ? photo.naturalWidth / photo.naturalHeight : 1;
  const c = getComputedStyle(card);
  const p = getComputedStyle(media.parentElement ?? media);
  const start: Pose = {
    left: r.left,
    top: r.top,
    width: r.width,
    height: r.height,
    ...focalOf(photo),
    // The card rounds the picture's top corners; the picture its own bottom ones (if any).
    radii: [
      px(c.borderTopLeftRadius),
      px(c.borderTopRightRadius),
      px(p.borderBottomRightRadius),
      px(p.borderBottomLeftRadius),
    ],
  };
  const goal = expectedPicture();
  const end: Pose = {
    ...goal,
    fx: start.fx,
    fy: start.fy,
    radii: [15, 15, 15, 15],
  };

  // Over the page: the page's white coming up over the old page, then going as the cake page comes up.
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.dataset.cardOpen = "";
  layer.inert = true;
  Object.assign(layer.style, {
    position: "fixed",
    inset: "0",
    zIndex: "8", // over the page, under the cookie bar (9) and the sticky header (10)
    // The old page under it is not there to use any more (pointer-events none again once the cake page is in).
    pointerEvents: "auto",
    contain: "strict",
  });
  const veil = document.createElement("div");
  Object.assign(veil.style, { position: "absolute", inset: "0" });
  const white = document.createElement("div");
  Object.assign(white.style, {
    position: "absolute",
    inset: "0",
    background: "var(--colour-paper)", // the page's own
    opacity: "0",
    // Its own layer: the jump to the top under it moves it as drawn (page-change.ts).
    willChange: "transform",
  });
  veil.append(white);

  // The picture: a box (moved and sized by transform), its corners, and the photo in it (moved so it is never
  // stretched, its crop going from the card's square to the page's portrait).
  const size = { width: goal.width, height: goal.height };
  const fly = document.createElement("div");
  Object.assign(fly.style, {
    position: "absolute",
    left: "0",
    top: "0",
    width: `${size.width}px`,
    height: `${size.height}px`,
    transformOrigin: "0 0",
    willChange: "transform",
  });
  const corners = document.createElement("div");
  Object.assign(corners.style, {
    position: "absolute",
    inset: "0",
    overflow: "hidden",
    background: getComputedStyle(media).backgroundColor,
    backgroundImage: getComputedStyle(media).backgroundImage,
  });
  const base = cover({ left: 0, top: 0, ...size }, aspect, start.fx, start.fy);
  // (drawn from its first frame: copy.ts)
  const picture = photo ? copyOf(photo, false) : document.createElement("div");
  picture.removeAttribute("loading");
  picture.removeAttribute("alt");
  picture.className = "";
  Object.assign(picture.style, {
    position: "absolute",
    left: "0",
    top: "0",
    width: `${base.width}px`,
    height: `${base.height}px`,
    maxWidth: "none",
    objectFit: "fill",
    transformOrigin: "0 0",
    willChange: "transform",
  });
  if (photo) corners.append(picture);
  fly.append(corners);
  layer.append(veil, fly);

  const f: Flight = {
    path,
    href,
    at: performance.now(),
    way: straightPath(start, end, CARD_TO_PAGE_MS),
    layer,
    veil,
    fly,
    moves: [],
    oldOut: new Animation(),
    media,
    asked: false,
    release: () => {},
    size,
    base: { width: base.width, height: base.height },
    aspect,
    target: null,
    seenAt: 0,
    ready: false,
    goal: null,
    frame: 0,
    done: false,
    onPop: () => finish(f, true),
    over: false,
  };
  addEventListener("popstate", f.onPop);
  // Drawn at the card, exactly as the card shows it, from the first frame.
  const first = frameOf(f, start);
  fly.style.transform = first.box;
  picture.style.transform = first.picture;
  corners.style.borderRadius = first.corners;
  document.body.append(layer);
  // The way starts once the picture is on screen at the card: on the second frame after the tap, or the third when
  // the second came slow — a way started in a slow frame is shown first already part-way along (a jump).
  let frames = 0;
  let last = 0;
  const wait = (now: number) => {
    if (f.over) return;
    frames += 1;
    if (frames === 3 || (frames === 2 && now - last < SLOW_FRAME_MS))
      return begin(f, picture, corners, white);
    last = now;
    f.frame = requestAnimationFrame(wait);
  };
  f.frame = requestAnimationFrame(wait);
  return f;
}

/** A frame this much later than the one before was a slow one. */
const SLOW_FRAME_MS = 50;

function begin(
  f: Flight,
  picture: HTMLElement,
  corners: HTMLElement,
  white: HTMLElement,
) {
  // The picture has left the card (the old page keeps it no longer).
  f.media.style.visibility = "hidden";
  const [box, pic, round] = keyframesOf(f);
  const timing = {
    duration: f.way.end,
    easing: "linear",
    fill: "forwards" as const,
  };
  f.moves = [
    f.fly.animate(box, timing),
    // Without a photo (the placeholder) the box alone carries the colour (the picture moves unseen).
    picture.animate(pic, timing),
    corners.animate(round, timing),
  ];
  f.oldOut = white.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: OLD_OUT_MS,
    easing: "cubic-bezier(0.33, 0, 0.2, 1)",
    fill: "forwards",
  });
  // The white whole (and drawn: a frame later), the page goes to its top under it and the cake page is asked for.
  f.oldOut.finished.then(
    () =>
      afterFrames(1, () => {
        if (f.over || f.asked) return;
        f.asked = true;
        keepPlace(); // Back shows the cakes where they were (page-change.ts)
        f.release = toTopHeld();
        goTo(f.href);
      }),
    () => {},
  );
  watch(f);
}

/**
 * The page came back from the browser's memory (Back) with a card's picture still on its way: the whole cake page had
 * loaded instead (page-reveal.ts). The cards show as they were, where they were (keepPlace at the hold).
 */
export function cardCameBack() {
  const f = flight;
  if (!f) return;
  finish(f, false);
  if (f.asked) putInPlace();
}

/**
 * A page change that loads the whole cake page while a card's picture is on its way (page-reveal.ts): the picture (a
 * picture of it) goes on to the cake page's main picture there, and the page comes up around it.
 */
export function cardReveal(): RevealPart | null {
  const f = flight;
  if (!f || f.over || !f.asked) return null;
  return {
    kind: "card",
    names: [[f.fly, "bbl-card-photo"]],
    photo: wayLeft(f),
  };
}

/** The rest of the picture's way, where it is on screen (page-reveal.ts RevealPhoto), in this many steps a second. */
const NOTE_RATE = 60;

function wayLeft(f: Flight): RevealPhoto {
  // The layer's own place (it may have been set in the page for the jump to the top).
  const o = f.layer.getBoundingClientRect();
  const end = f.way.end;
  const from = Math.min(
    end,
    Math.max(0, Number(f.moves[0]?.currentTime ?? end)),
  );
  const ms = end - from;
  const steps = Math.max(1, Math.ceil((ms / 1000) * NOTE_RATE));
  const r = (v: number) => Math.round(v * 100) / 100;
  const boxes: number[][] = [];
  for (let i = 0; i <= steps; i++) {
    const p = f.way.at(from + (ms * i) / steps);
    boxes.push([r(o.left + p.left), r(o.top + p.top), r(p.width), r(p.height)]);
  }
  return { zero: revealClock(), ms: r(ms), boxes };
}

/**
 * On the cake page's first layout: its main picture (`target`) is where the picture coming out of the card lands.
 * It waits unseen till then. Returns a cleanup for the picture leaving the page.
 */
export function landCardOpen(target: HTMLElement | null): () => void {
  const f = flight;
  if (!target) return () => {};
  if (!f || f.done || f.path !== location.pathname) {
    notePicture(target);
    return () => {};
  }
  f.target = target;
  target.style.opacity = "0";
  return () => {
    if (f.target === target) f.target = null;
    target.style.opacity = "";
  };
}
