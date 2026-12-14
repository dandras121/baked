// Changing pages without a flash on Safari (Bohoka's iPad videos 2026-12-14 18:28 and 18:30: „villanás”, mostly after
// scrolling down a page). Measured frame by frame in those videos, Safari showed for 3–4 frames what was meant to be
// covered:
// - a cover put on screen in the same moment as the new page was drawn late (the new page showed first);
// - when the page jumped to the new page's top, the parts held to the screen (the sticky header, the covers: fixed)
//   left the screen for those frames (a white screen, the header gone).
// So a page change is held at its click till what covers the old page is on screen and drawn; then the page goes to
// its top while the parts on screen sit in the page itself (not held to the screen), so they cannot fall behind the
// jump; only then the router puts the new page in (page-entrance.ts, card-to-page.ts). The parts are held to the
// screen again once the motion is over.

type Router = { push: (href: string, options?: { scroll?: boolean }) => void };
let router: Router | null = null;

/** The app's router (motion-root.tsx), for the page changes held here. */
export function setPageRouter(r: Router | null) {
  router = r;
}

/** Puts the page at `href` in (the page is already at its top: the router leaves the scroll as it is). */
export function goTo(href: string) {
  if (router) router.push(href, { scroll: false });
  else location.assign(href);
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
 * screen again, as before.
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
