// Changing pages without a flash on Safari. Measured frame by frame in Bohoka's videos (2026-12-14; the iPad one at
// 20:24 most clearly): whatever Safari has to draw anew — a part just put on screen, or a part whose hold on the
// screen changed (sticky or fixed set into the page) — shows blank till a later frame: one to three frames on an idle
// page, till the page's work is done on a busy one (100 ms while the new page was put in). Parts that stay as they
// are keep their picture: they may move, fade or scroll. So a page change from a link (page-entrance.ts):
// - is held at its click till the old page's copy has been on screen HOLD_MS and HOLD_FRAMES frames (surely drawn);
// - then the page goes to its top under the copy, plainly (goToTop): the header, the copy and the bars held to the
//   screen stay exactly as they are. Setting them into the page for the jump (pinHeld) is what made the header and
//   the copy blank while the page's top showed: the jump Bohoka saw, the bigger the further down he was;
// - only then is the new page asked for (goTo);
// - where the page was is kept for Back (keepPlace, below).
// pinHeld stays for the phone / tablet menu (ANIM-03) and the cake card (card-to-page.ts): what covers the page there
// has been on screen long before and needs no drawing (the menu's moving circles, the card's plain white).

type Router = {
  push: (href: string, options?: { scroll?: boolean }) => void;
  replace: (href: string, options?: { scroll?: boolean }) => void;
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
