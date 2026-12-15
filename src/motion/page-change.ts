// Changing pages without a flash on the iPhone and iPad. Measured frame by frame in Bohoka's videos (2026-12-14, the
// iPad at 20:24 and 23:37) and found in Safari's own code (WebKit bug 310087, fixed there in April 2026, still on
// devices): when the page jumps somewhere itself (scrollTo at once), Safari draws the next frames — about five — as
// if the page were still where it was. Every part drawn on a layer of its own that is now on screen comes out blank:
// the sticky header, the old page's still copy, a full-screen bar; the plain page under them shows through (the old
// page's top, the jump Bohoka saw — the further down he was, the more of it). Whether those parts are held to the
// screen or set into the page for the jump makes no difference (both were tried). A scroll Safari makes itself, as
// for a finger (scrollTo smoothly), has no such frames. So a page change from a link (page-entrance.ts):
// - puts the old page's copy on screen, still, over the page (it is drawn within a frame or two: whenDrawn);
// - then the page goes to its top under the copy (glideTo): smoothly on an iPhone or iPad — the copy, the header and
//   the bars stay exactly as they are, nothing on screen moves — and at once elsewhere (no such frames there);
// - the new page is asked for (goTo) as the page sets off; on an iPhone or iPad it may come while the page still
//   glides (Safari's glide takes about 0.3 s, Bohoka 2026-12-15: „picit lassú … annak bekövetkezésén”): it is held
//   under the header (sticky: Safari holds it there itself, as the header) and rises from there, the page keeping
//   room below it till it is at its top (makeRoom), and nothing the new page focuses scrolls the page (focusInPlace);
// - where the page was is kept for Back (keepPlace, below).
// The phone / tablet menu (ANIM-03) goes to the top the same way under its white. The cake card (card-to-page.ts)
// still jumps at once, its parts set in the page for it (pinHeld): Bohoka accepted it as it is (2026-12-14).

type Router = {
  push: (href: string, options?: { scroll?: boolean }) => void;
  replace: (href: string, options?: { scroll?: boolean }) => void;
  prefetch?: (href: string) => void;
};
let router: Router | null = null;

/** The app's router (motion-root.tsx), for the page changes held here. */
export function setPageRouter(r: Router | null) {
  router = r;
}

/**
 * Puts the page at `href` in. The page is already at its top: the router leaves the scroll as it is — unless `scroll`
 * (then the router takes the new page to its top itself, as usual).
 */
export function goTo(href: string, replace = false, scroll = false) {
  if (!router) location[replace ? "replace" : "assign"](href);
  else if (replace) router.replace(href, { scroll });
  else router.push(href, { scroll });
}

/**
 * Starts fetching the page at `href` now: a held page change (page-entrance.ts) asks for it only once the page is at
 * its top, and by then it is there (the router keeps it; a page fetched already is not fetched again).
 */
export function fetchAhead(href: string) {
  try {
    router?.prefetch?.(href);
  } catch {
    // (it is fetched when it is asked for, as usual)
  }
}

/** Runs `fn` on the `n`th frame from now. Returns a cancel. */
export function afterFrames(n: number, fn: () => void): () => void {
  let id = 0;
  let left = n;
  const tick = () => {
    left -= 1;
    if (left <= 0) fn();
    else id = requestAnimationFrame(tick);
  };
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}

/** A part put on screen is drawn by then, even on a busy page (above): at least this long (ms)… */
export const HOLD_MS = 150;
/** …and this many frames (each one a chance to draw it). */
export const HOLD_FRAMES = 8;

/** Whether a part put on screen `ms` ago, `frames` frames ago, has surely been drawn. Pure. */
export function heldLongEnough(ms: number, frames: number) {
  return ms >= HOLD_MS && frames >= HOLD_FRAMES;
}

/** Runs `fn` once a part put on screen now has surely been drawn (heldLongEnough). Returns a cancel. */
export function afterHold(fn: () => void): () => void {
  const from = performance.now();
  let frames = 0;
  let id = requestAnimationFrame(function tick() {
    frames += 1;
    if (heldLongEnough(performance.now() - from, frames)) fn();
    else id = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(id);
}

/** Takes the page to its top (or to `x`, `y`) at once, everything on screen left as it is. */
export function goToTop(x = 0, y = 0) {
  if (scrollX !== x || scrollY !== y)
    scrollTo({ left: x, top: y, behavior: "instant" });
}

let blanks: boolean | undefined;
/**
 * Whether a jump the page makes itself blanks the parts drawn on their own layers for a few frames here (above): the
 * iPhone and iPad, every browser on them (Safari's engine; -webkit-touch-callout is theirs alone, an iPad that calls
 * itself a Mac included).
 */
export function jumpsBlank() {
  if (blanks === undefined)
    blanks =
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("-webkit-touch-callout", "none");
  return blanks;
}

/**
 * Frames a copy just put on screen gets before the page moves under it (whenDrawn): it is drawn in the first, and its
 * picture is sent before anything asked for in the second (the jump or the glide comes after it, never before).
 */
export const DRAWN_FRAMES = 2;

/** Runs `fn` once a part put on screen now is surely drawn (DRAWN_FRAMES). Returns a cancel. */
export function whenDrawn(fn: () => void): () => void {
  return afterFrames(DRAWN_FRAMES, fn);
}

/** Longest the page takes to glide (ms) with no finger on the screen; should it not be there by then, it jumps. */
export const GLIDE_MS = 2000;
/** The page has not moved this long (ms) short of where it glides to (a finger stopped it): it glides on. */
export const STALL_MS = 150;

/**
 * One frame of a glide (glideTo), from where it stands. `steady`: frames running the page has read as there (with
 * this one); `fingers`: fingers on the screen; `sinceFree` (ms): since the glide set off or the last finger came off;
 * `sinceMoved` (ms): since the page last moved. Pure.
 * - "there": two frames running (Safari's last step has come with it);
 * - "jump": not there GLIDE_MS after it set off, no finger on the screen;
 * - "again": stopped short (a finger stopped it, or Safari never started), no finger on the screen any more;
 * - "on": gliding (or a finger is on the screen: the page is the visitor's till it comes off).
 */
export function glideStep(p: {
  steady: number;
  fingers: number;
  sinceFree: number;
  sinceMoved: number;
}): "there" | "jump" | "again" | "on" {
  if (p.steady >= 2) return "there";
  if (p.steady > 0 || p.fingers > 0) return "on";
  if (p.sinceFree >= GLIDE_MS) return "jump";
  if (p.sinceMoved >= STALL_MS) return "again";
  return "on";
}

const TOUCHES = ["touchstart", "touchend", "touchcancel"] as const;

/**
 * Takes the page to `x`, `y` (its top by default) and runs `done` once it is there: on an iPhone or iPad smoothly — a
 * scroll Safari makes itself, which never blanks a part (above) — elsewhere at once (`done` then runs straight away).
 * A finger that stops it on the way has the page till it comes off; then it glides on (glideStep). Returns a stop
 * (`done` is not run then; the page stays where it has got to).
 */
export function glideTo(done: () => void, x = 0, y = 0): () => void {
  const top = Math.max(
    0,
    Math.min(y, document.documentElement.scrollHeight - innerHeight),
  );
  const left = Math.max(0, x);
  const there = () =>
    Math.abs(scrollX - left) < 1 && Math.abs(scrollY - top) < 1;
  if (there() || !jumpsBlank()) {
    goToTop(left, top);
    done();
    return () => {};
  }
  const glide = () => scrollTo({ left, top, behavior: "smooth" });
  let frame = 0;
  let steady = 0;
  let fingers = 0;
  let free = performance.now();
  let moved = free;
  let last = [scrollX, scrollY];
  const touch = (e: TouchEvent) => {
    fingers = e.touches.length;
    if (!fingers) free = moved = performance.now();
  };
  for (const t of TOUCHES)
    addEventListener(t, touch, { capture: true, passive: true });
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const t of TOUCHES) removeEventListener(t, touch, { capture: true });
  };
  const check = () => {
    const now = performance.now();
    steady = there() ? steady + 1 : 0;
    if (scrollX !== last[0] || scrollY !== last[1]) moved = now;
    last = [scrollX, scrollY];
    const step = glideStep({
      steady,
      fingers,
      sinceFree: now - free,
      sinceMoved: now - moved,
    });
    if (step === "there" || step === "jump") {
      if (step === "jump") goToTop(left, top);
      stop();
      done();
      return;
    }
    if (step === "again") {
      glide();
      moved = now;
    }
    frame = requestAnimationFrame(check);
  };
  glide();
  frame = requestAnimationFrame(check);
  return stop;
}

/**
 * Keeps the page (`page`: the parent of the content, page-shell.module.css) at least as long as it is now, however
 * short the new page put in while it glides to its top: else the browser would take it up at once to its new end (a
 * jump: the flash above). Returns the release (the page at its top by then: nothing moves).
 */
export function makeRoom(page: HTMLElement): () => void {
  const room = Math.ceil(document.documentElement.scrollHeight);
  page.style.setProperty("--glide-room", `${room}px`);
  return () => page.style.removeProperty("--glide-room");
}

let focusHolds = 0;
let ownFocus: PropertyDescriptor | undefined;

/**
 * While a page change is on its way (page-entrance.ts), a part the new page focuses (its title, say) takes the focus
 * where it is, without scrolling the page to it: the browser would jump there at once (on an iPhone or iPad the
 * flash above) while the page glides to its top, or while the new page is still below the screen, and the page would
 * open scrolled down. Returns the release (each hold is released once; the last one puts focus back as it was).
 */
export function focusInPlace(): () => void {
  if (focusHolds++ === 0) {
    const proto = HTMLElement.prototype;
    ownFocus = Object.getOwnPropertyDescriptor(proto, "focus");
    const focus = proto.focus;
    proto.focus = function (this: HTMLElement, options?: FocusOptions) {
      focus.call(this, { ...options, preventScroll: true });
    };
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--focusHolds > 0) return;
    const proto = HTMLElement.prototype;
    if (ownFocus) Object.defineProperty(proto, "focus", ownFocus);
    else delete (proto as { focus?: unknown }).focus;
    ownFocus = undefined;
  };
}

// Back to where the visitor was. A page change here takes the page to its top before the new page's history entry is
// made, and the browser keeps a page's scroll as it is then: Back opened the page at its top, not where the visitor
// left it. So where it was is kept in its history entry (keepPlace), the browser leaves the scroll of that entry to
// the app, and Back or Forward to it puts the page there as it is shown (putInPlace: React shows it inside the
// popstate event, before a listener added after the router's runs).
const PLACE = "bblPlace";

/** The page is about to go to its top for a page change: where it is now is kept for Back (above). */
export function keepPlace() {
  try {
    history.replaceState({ ...history.state, [PLACE]: [scrollX, scrollY] }, "");
    history.scrollRestoration = "manual";
  } catch {
    // (Back then opens the page at its top)
  }
}

/** The page change did not come (this page stays): the browser keeps its scroll again, as usual. */
export function forgetPlace() {
  history.scrollRestoration = "auto";
}

/**
 * A new page is shown (a page change was put in, or the page loaded). Its history entry's place, when kept and its
 * scroll left to the app (Back or Forward to a page left by a page change here; a new page's entry has none): the
 * page goes there. Then the browser keeps its scroll as usual again — only once the Back is over: Safari puts the
 * page where it kept it itself (the top) at the end of the Back, unless the scroll is still the app's then. Returns
 * whether it put the page in its place. `glided`: below.
 */
export function putInPlace(glided = false): boolean {
  const place = (history.state as Record<string, unknown> | null)?.[PLACE];
  setTimeout(forgetPlace, 0);
  if (history.scrollRestoration !== "manual" || !Array.isArray(place))
    return false;
  const x = Number(place[0]) || 0;
  const y = Number(place[1]) || 0;
  goToTop(x, y);
  // `glided`: the page was still gliding to its top (page-entrance.ts glideUnder); should the browser's glide have
  // moved it once more after this (Safari stops its glide for it; Chromium may not), it goes there again.
  if (glided) afterFrames(1, () => goToTop(x, y));
  return true;
}

/** A page link's address, when a plain click on it changes the page inside the app (else null). */
export function pageLink(
  e: MouseEvent,
): { a: HTMLAnchorElement; url: URL } | null {
  if (e.defaultPrevented || e.button !== 0) return null;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>(
    "a[href]",
  );
  if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download"))
    return null;
  // A link that is a button does its own thing (the footer's Cookie preferences opens the cookie panel; its address
  // is only for a browser without JavaScript).
  if (a.getAttribute("role") === "button") return null;
  // The phone / tablet menu changes the page itself (ANIM-03).
  if (a.closest("[data-menu-overlay]")) return null;
  let url: URL;
  try {
    url = new URL(a.href);
  } catch {
    return null;
  }
  if (url.origin !== location.origin) return null;
  if (/^\/(api|admin|dev|media|_next)(\/|$)/.test(url.pathname)) return null;
  if (url.pathname === location.pathname) return null; // the same page (another query or #): as it is
  return { a, url };
}

/** The parts held to the screen that stay on screen over a page change. */
const HELD = [
  "[data-site-header]",
  "[data-menu-overlay]",
  "[data-entrance-old]",
  "[data-card-open]",
  "[data-cookie-bar]",
  "[data-my-order-button]",
].join(", ");

const PROPS = [
  "position",
  "inset",
  "top",
  "left",
  "right",
  "bottom",
  "width",
  "height",
] as const;

/**
 * Sets every part held to the screen (sticky or fixed) into the page itself, exactly where it shows now once the page
 * is at `scrollTo` (the top: 0; or where it is, when it has just jumped there). Returns the release: held to the
 * screen again, as before. For the menu (ANIM-03) and the cake card only (see above).
 */
export function pinHeld(scrollTo: number): () => void {
  const dy = scrollY - scrollTo;
  const dx = scrollTo === 0 ? scrollX : 0;
  const pins = [...document.querySelectorAll<HTMLElement>(HELD)].flatMap(
    (el) => {
      const s = getComputedStyle(el);
      if (s.display === "none") return [];
      if (s.position !== "fixed" && s.position !== "sticky") return [];
      return [
        {
          el,
          sticky: s.position === "sticky",
          top: parseFloat(s.top) || 0,
          before: el.getBoundingClientRect(),
          width: el.offsetWidth,
          height: el.offsetHeight,
          saved: PROPS.map((p) => el.style.getPropertyValue(p)),
        },
      ];
    },
  );
  for (const p of pins) {
    const st = p.el.style;
    if (p.sticky) {
      // Where it sits in the page: at the top, that is where it was held.
      st.position = "relative";
      st.top = `${p.top}px`;
    } else {
      st.position = "absolute";
      st.inset = "auto";
      st.top = "0px";
      st.left = "0px";
      st.width = `${p.width}px`;
      st.height = `${p.height}px`;
    }
  }
  for (const p of pins) {
    const r = p.el.getBoundingClientRect();
    // Once the page is at `scrollTo`, everything in it shows `dy` lower than now.
    p.el.style.top = `${(p.sticky ? p.top : 0) + p.before.top - (r.top + dy)}px`;
    if (!p.sticky) p.el.style.left = `${p.before.left - (r.left + dx)}px`;
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    for (const p of pins)
      PROPS.forEach((prop, i) => {
        if (p.saved[i]) p.el.style.setProperty(prop, p.saved[i]);
        else p.el.style.removeProperty(prop);
      });
  };
}

/** Takes the page to its top at once, the parts on screen set in the page for it (pinHeld). Returns the release. */
export function toTopHeld(): () => void {
  if (scrollY === 0 && scrollX === 0) return () => {};
  const release = pinHeld(0);
  scrollTo({ top: 0, left: 0, behavior: "instant" });
  return release;
}
