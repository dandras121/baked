// A page change that loads the whole page (Bohoka's video 2026-12-16: „Néha még előfordulnak ilyenek, hogy nincs
// oldalváltás animáció, csak hirtelen váltás”). Inside the app a page change only fetches the new page's content; a
// page left open while a new version of the site went live gets the new version's content, and then the whole new
// page loads (Next.js never mixes an old page with new parts: next.config.ts deploymentId). The old page is gone
// then, so only the browser's own pictures of it can still show it (a cross-document view transition; inside the app
// the page change keeps using the page's own copy: page-entrance.ts says why). The page change opens as it would
// inside the app (page-reveal.css):
// - rise: the new page rises over the old one and bounces off the header (page-entrance.css);
// - menu: the circles of the phone / tablet menu shrink back to its button over the new page (ANIM-03);
// - card: a cake card's picture goes on to the cake page's main picture, the page comes up around it (card-to-page.ts).
// None on Back or Forward or a reload (as inside the app), from one checkout step to the next (the step's own rise
// runs: step-motion.tsx), with reduced motion, without JavaScript (page-reveal.css says why), or in a browser without
// them (Firefox: the new page simply shows).
// The old page names its parts and leaves a note as it is left (pageswap, below); the new page reads the note before
// its first frame and plays the kind (layout.tsx PAGE_REVEAL).

export type RevealKind = "rise" | "menu" | "card";

/** The note the old page leaves for the new one (sessionStorage; read once, by layout.tsx PAGE_REVEAL). */
export const REVEAL_NOTE = "bbl:page-reveal";

/** A motion the new page plays on a picture of the old page (`pseudo`: its ::view-transition-old(…)). */
export type RevealTrack = {
  pseudo: string;
  keyframes: Keyframe[];
  duration: number;
  /** Below 0: the motion goes on from that far in (it had set off on the old page). */
  delay?: number;
};

/**
 * A card's picture still on its way as the page is left (card-to-page.ts). The page being left keeps drawing it on its
 * way till the new page shows (Safari and Chrome both; Bohoka's iPad would show it jump back to where it was when
 * the page was pictured): the new page goes on from where it is by then. `boxes`: where it is on screen (x, y, width,
 * height), evenly from that moment (`zero`, revealClock) to the end of its way (`ms` later).
 */
export type RevealPhoto = { zero: number; ms: number; boxes: number[][] };

export type RevealNote = {
  v: 1;
  kind: RevealKind;
  /** The new page's path. */
  to: string;
  /** When the old page was left (Date.now()). */
  t: number;
  /** The cookie bar / “My order” was on screen: the new page shows it at once, as it was (no entrance of its own). */
  cookie?: boolean;
  order?: boolean;
  tracks?: RevealTrack[];
  /** The menu button's arrow turning back (played on the new page's own arrow, which is on screen live). */
  arrow?: { keyframes: Keyframe[]; duration: number; delay?: number };
  photo?: RevealPhoto;
};

/** What a motion going on as the page is left adds: its kind, the parts it names, the tracks. */
export type RevealPart = {
  kind: RevealKind;
  names?: [Element | null | undefined, string][];
  tracks?: RevealTrack[];
  arrow?: RevealNote["arrow"];
  photo?: RevealPhoto;
};

/** A clock both pages share (ms): the new page's own clock starts again from 0 (layout.tsx PAGE_REVEAL has its twin). */
export function revealClock() {
  return performance.timeOrigin
    ? performance.timeOrigin + performance.now()
    : Date.now();
}

type Provider = () => RevealPart | null;
const providers = new Set<Provider>();

/** A motion that may be going on as the page is left tells what it adds (mobile-menu.tsx, card-to-page.ts, …). */
export function provideReveal(p: Provider): () => void {
  providers.add(p);
  return () => providers.delete(p);
}

const RANK: Record<RevealKind, number> = { menu: 3, card: 2, rise: 1 };
const CHECKOUT_STEP = /^\/order\/(when|details|pay)\/?$/;

/**
 * Which kind opens the new page (pure). `type`: how it was reached (the Navigation API's push, replace, traverse,
 * reload); `going`: the kinds of the motions going on as the page is left (the menu before a card before the rise).
 * Otherwise the rise, where the entrance would run inside the app (page-entrance.ts entranceRuns).
 */
export function revealKind(p: {
  from: string;
  to: string;
  type: string | null;
  going: RevealKind[];
}): RevealKind | null {
  if (p.type !== "push" && p.type !== "replace") return null;
  const best = [...p.going].sort((a, b) => RANK[b] - RANK[a])[0];
  if (best) return best;
  if (p.from === p.to) return null;
  if (CHECKOUT_STEP.test(p.from) && CHECKOUT_STEP.test(p.to)) return null;
  return "rise";
}

/** The parts named as the page was left: unnamed again should it come back from the browser's memory (Back). */
let named: (HTMLElement | SVGElement)[] = [];

function forgetNames() {
  for (const el of named) el.style.viewTransitionName = "";
  named = [];
}

/**
 * The page is being left for another one (pageswap): with a view transition (page-reveal.css) the old page's parts
 * are named and the note is left for the new page; else (or when no kind fits) the browser's transition is skipped.
 */
export function onPageSwap(e: Event) {
  const { viewTransition: vt, activation } = e as PageSwapEvent;
  try {
    sessionStorage.removeItem(REVEAL_NOTE);
  } catch {
    // (no note then)
  }
  if (!vt) return;
  let to: URL | null = null;
  try {
    to = activation?.entry.url ? new URL(activation.entry.url) : null;
  } catch {
    to = null;
  }
  const html = document.documentElement;
  const reduced =
    html.dataset.motion === "reduce" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  const parts: RevealPart[] = [];
  for (const p of providers) {
    try {
      const part = p();
      if (part) parts.push(part);
    } catch {
      // (that motion adds nothing)
    }
  }
  const kind =
    to && to.origin === location.origin && !reduced
      ? revealKind({
          from: location.pathname,
          to: to.pathname,
          type: activation?.navigationType ?? null,
          going: parts.map((p) => p.kind),
        })
      : null;
  if (!to || !kind) {
    vt.skipTransition();
    return;
  }
  const part = parts.find((p) => p.kind === kind);
  const cookie = document.querySelector("[data-cookie-bar]");
  const order = document.querySelector("[data-my-order-button]");
  const names = [...(part?.names ?? [])];
  // The bars stay on screen, over the coming page (inside the app they are over it too); the menu covers them.
  if (kind !== "menu")
    names.push([cookie, "bbl-cookie-bar"], [order, "bbl-my-order"]);
  forgetNames();
  for (const [el, name] of names) {
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) continue;
    el.style.viewTransitionName = name;
    named.push(el);
  }
  const note: RevealNote = {
    v: 1,
    kind,
    to: to.pathname,
    t: Date.now(),
    cookie: !!cookie,
    order: !!order,
    tracks: part?.tracks,
    arrow: part?.arrow,
    photo: part?.photo,
  };
  try {
    sessionStorage.setItem(REVEAL_NOTE, JSON.stringify(note));
  } catch {
    // Without the note the new page could not tell the kind: it simply shows.
    vt.skipTransition();
  }
}

/** The page came back from the browser's memory (Back, Forward): its parts are no longer named. */
export function revealCameBack() {
  forgetNames();
}

/**
 * The cookie bar or “My order” that the old page showed: shown on the new page at once, as it was (no entrance; it
 * stayed on screen through the page change). True once, for the first one shown after the page loaded.
 */
export function takeSteady(part: "cookie" | "order"): boolean {
  if (typeof document === "undefined") return false;
  const html = document.documentElement;
  const attr = `data-steady-${part}`;
  if (!html.hasAttribute(attr)) return false;
  html.removeAttribute(attr);
  return true;
}
