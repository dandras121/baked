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
// - only once it is there is the new page asked for (goTo);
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

/** Frames a copy just put on screen gets before the page moves under it on an iPhone or iPad (whenDrawn). */
const DRAWN_FRAMES = 3;

/**
 * Runs `fn` once a part put on screen now is surely drawn: on an iPhone or iPad three frames (its picture is sent on
 * the second, before anything asked for after it); elsewhere as afterHold. Returns a cancel.
 */
export function whenDrawn(fn: () => void): () => void {
  return jumpsBlank() ? afterFrames(DRAWN_FRAMES, fn) : afterHold(fn);
}

/** Longest the page takes to glide (ms); should it not be there by then (a finger stopped it), it jumps. */
const GLIDE_MS = 2000;

/**
 * Takes the page to `x`, `y` (its top by default) and runs `done` once it is there: on an iPhone or iPad smoothly — a
 * scroll Safari makes itself, which never blanks a part (above) — elsewhere at once (`done` then runs straight away).
 * Returns a stop (`done` is not run then; the page stays where it has got to).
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
  let frame = 0;
  let steady = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
  const finish = () => {
    stop();
    done();
  };
  // There once it reads so two frames running (Safari's last step has come with it).
  const check = () => {
    steady = there() ? steady + 1 : 0;
    if (steady >= 2) finish();
    else frame = requestAnimationFrame(check);
  };
  const timer = window.setTimeout(() => {
    goToTop(left, top);
    finish();
  }, GLIDE_MS);
  scrollTo({ left, top, behavior: "smooth" });
  frame = requestAnimationFrame(check);
  return stop;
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
 * whether it put the page in its place.
 */
export function putInPlace(): boolean {
  const place = (history.state as Record<string, unknown> | null)?.[PLACE];
  setTimeout(forgetPlace, 0);
  if (history.scrollRestoration !== "manual" || !Array.isArray(place))
    return false;
  goToTop(Number(place[0]) || 0, Number(place[1]) || 0);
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
