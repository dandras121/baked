"use client";

import { Ombre } from "@/components/ui/ombre";
import { usePathname, useRouter } from "next/navigation";
import { skipNextEntrance } from "@/motion/page-entrance";
import { afterFrames, glideTo } from "@/motion/page-change";
import { provideReveal } from "@/motion/page-reveal";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type MouseEvent,
} from "react";
import { isMotionReduced } from "@/motion/reduced-motion";
import {
  LANDSCAPE_QUERY,
  menuGeometry,
  menuRows,
  menuTracks,
  SELECT,
  type MenuPart,
} from "./menu-timeline";
import { activeIndexFor, NAV_ITEMS } from "./nav-items";
import { FacebookIcon, InstagramIcon } from "@/components/ui/social-icons";
import styles from "./mobile-menu.module.css";

export type SocialLink = { url: string; label: string };

type Phase = "closed" | "opening" | "open" | "closing" | "selecting";

const DESKTOP_MIN = 1120;
const MENU_ID = "site-menu";
/** Frames after going back to the page's own history entry by which its place is surely put back (select). */
const RESTORED_FRAMES = 3;

const samePath = (a: string, b: string) =>
  a.replace(/\/$/, "") === b.replace(/\/$/, "");

const isPlainClick = (e: MouseEvent) =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/**
 * The screen the circles must cover: the window, or the layers' own height when taller — on the iPhone they reach
 * down behind Safari's bottom bar (100lvh), so the white never stops at its top edge (Bohoka 2026-12-16).
 */
const screenOf = (layer: HTMLElement | null) => ({
  width: window.innerWidth,
  height: Math.max(window.innerHeight, layer?.offsetHeight ?? 0),
});

/**
 * Phone and tablet menu (< 1120 px): the “menu” button and the overlay with the two circles
 * (ANIMATIONS §4, ANIM-01 open, ANIM-02 close, ANIM-03 select and navigate).
 * The overlay is fixed to the screen under the header bar; the page behind is inert while it shows.
 */
export function MobileMenu({
  instagram,
  facebook,
}: {
  instagram: SocialLink | null;
  facebook: SocialLink | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const active = activeIndexFor(pathname);

  // The menu's pages are ready before they are asked for (Bohoka 2026-12-14: no wait after a press). On a phone the
  // links sit in the closed menu, never on screen, so nothing would fetch them ahead; the page buttons that lead
  // there (Start enquiry, …) then open at once too.
  useEffect(() => {
    const ahead = () => NAV_ITEMS.forEach((item) => router.prefetch(item.href));
    // Safari has no requestIdleCallback: a second after load instead.
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(ahead, { timeout: 2000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(ahead, 1000);
    return () => clearTimeout(id);
  }, [router]);

  const [phase, setPhase] = useState<Phase>("closed");
  // The current page's item is SemiBold (Bohoka 2026-10-30). A tap moves it at once (the weight
  // change is a 200 ms transition, inside the 0–240 ms before the hand-over); route changes follow.
  const [bold, setBold] = useState(active);
  const [seenActive, setSeenActive] = useState(active);
  if (active !== seenActive) {
    setSeenActive(active);
    setBold(active);
  }
  const [isPending, startTransition] = useTransition();
  const [reveal, setReveal] = useState<{
    navStarted: boolean;
    holdDone: boolean;
  } | null>(null);

  const button = useRef<HTMLButtonElement>(null);
  const pink = useRef<HTMLDivElement>(null);
  const white = useRef<HTMLDivElement>(null);
  const arrow = useRef<SVGSVGElement>(null);
  const items = useRef<HTMLUListElement>(null);
  const social = useRef<HTMLDivElement>(null);
  const running = useRef<Animation[]>([]);
  const timers = useRef<number[]>([]);
  const historyPushed = useRef(false);
  const ignorePop = useRef<(() => void) | null>(null);
  /** The page behind on its way to its top under the menu (page-change.ts glideTo): stops it. */
  const stopGlide = useRef<() => void>(() => {});
  const phaseRef = useRef<Phase>("closed");
  /** Every phase change goes through here, so handlers always see the current phase. */
  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  const later = useCallback((ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);
  const stopAnimations = useCallback(() => {
    for (const a of running.current) a.cancel();
    running.current = [];
  }, []);
  const stopAll = useCallback(() => {
    stopAnimations();
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
    stopGlide.current();
    stopGlide.current = () => {};
  }, [stopAnimations]);
  /** Where focus goes once the next phase has rendered (the page is no longer inert by then). */
  const focusNext = useRef<"button" | "main" | null>(null);
  const setLive = (live: boolean) =>
    items.current?.toggleAttribute("data-live", live);

  /** Play one sampled part on every layer; resolves when it ends (or at once with reduced motion). */
  const playPart = useCallback((part: MenuPart): Promise<void> => {
    const btn = button.current?.getBoundingClientRect();
    if (!btn || isMotionReduced()) return Promise.resolve();
    const g = menuGeometry(
      { right: btn.right, top: btn.top },
      screenOf(white.current),
    );
    const landscape = window.matchMedia(LANDSCAPE_QUERY).matches;
    const tracks = menuTracks(menuRows(part, landscape), g);
    const opts: KeyframeAnimationOptions = {
      duration: tracks.duration,
      easing: "linear",
      fill: "forwards",
    };
    const pairs: [Element | null | undefined, Keyframe[]][] = [
      [pink.current, tracks.pink],
      [white.current, tracks.white],
      [arrow.current, tracks.arrow],
      [items.current, tracks.menu],
      [social.current, tracks.social],
    ];
    const anims = pairs
      .filter(([el]) => el)
      .map(([el, k]) => el!.animate(k, opts));
    running.current.push(...anims);
    return anims[0].finished.then(
      () => undefined,
      () => undefined,
    );
  }, []);

  // History: opening pushes one entry so that Back only closes the menu (A§3.4).
  const pushEntry = () => {
    if (historyPushed.current) return;
    window.history.pushState(
      { ...window.history.state, bblMenu: true },
      "",
      window.location.href,
    );
    historyPushed.current = true;
  };
  const dropEntry = (after?: () => void) => {
    if (!historyPushed.current) {
      after?.();
      return;
    }
    historyPushed.current = false;
    ignorePop.current = after ?? (() => {});
    window.history.back();
  };

  const open = () => {
    if (phaseRef.current !== "closed") return; // input lock (A§1.5)
    pushEntry();
    go("opening");
  };

  // ANIM-01 starts once the overlay is on screen.
  useLayoutEffect(() => {
    if (phase !== "opening") return;
    setLive(false);
    const reduced = isMotionReduced();
    later(reduced ? 0 : SELECT.interactiveAtMs, () => {
      setLive(true);
      items.current?.querySelector("a")?.focus();
    });
    void playPart("open").then(() => {
      if (phaseRef.current === "opening") go("open");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- later and go only touch refs and setters
  }, [phase, playPart]);

  const close = useCallback(
    (fromBack = false) => {
      if (phaseRef.current !== "open") return; // input lock while animating (A§1.5)
      stopAll();
      setLive(false);
      go("closing");
      if (!fromBack) dropEntry();
      else historyPushed.current = false;
      void playPart("close").then(() => {
        if (phaseRef.current !== "closing") return;
        focusNext.current = "button";
        go("closed");
      });
    },

    [playPart, stopAll],
  );

  /** ANIM-03: hand over to the new page at 240 ms, reveal it 300–920 ms (no underline, Bohoka 2026-10-29). */
  const select = (i: number) => {
    const p = phaseRef.current;
    if (
      p !== "open" &&
      !(p === "opening" && items.current?.hasAttribute("data-live"))
    )
      return;
    stopAll();
    setLive(false);
    go("selecting");
    setBold(i);
    const href = NAV_ITEMS[i].href;
    const same = i === active && samePath(pathname, href);
    const reduced = isMotionReduced();

    const navigate = () => {
      setReveal({ navStarted: true, holdDone: reduced });
      startTransition(() => {
        if (same && !window.location.search && !window.location.hash)
          router.refresh();
        else {
          if (!same) skipNextEntrance(); // ANIM-03 reveals the new page itself
          router.replace(href);
        }
      });
      later(reduced ? 0 : SELECT.holdUntilMs - SELECT.handoffMs, () =>
        setReveal((r) => (r ? { ...r, holdDone: true } : r)),
      );
    };
    // The page behind goes to its top under the white before the new page is asked for: smoothly on an iPhone or
    // iPad (a jump there blanked the menu and the header for a few frames: page-change.ts). From the tap; for the
    // same page once the menu's history entry has gone.
    let atTop = false;
    let then: (() => void) | null = null;
    const toTop = () => {
      stopGlide.current = glideTo(() => {
        atTop = true;
        stopGlide.current = () => {};
        then?.();
      });
    };
    const whenAtTop = (fn: () => void) => {
      if (atTop) fn();
      else then = fn;
    };
    setReveal({ navStarted: false, holdDone: false });
    if (!same) toTop();
    later(reduced ? 0 : SELECT.handoffMs, () => {
      // The menu's history entry goes first, so the new page takes the old page's place after it.
      if (same)
        // Going back to the page's entry puts the page where it was kept there (where it still is): the browser just
        // after the popstate, Safari a frame later. The page goes to its top after that (it went back down: §7.2
        // says the page reloads at its top).
        dropEntry(() => {
          stopGlide.current = afterFrames(RESTORED_FRAMES, () => {
            toTop();
            whenAtTop(navigate);
          });
        });
      else {
        historyPushed.current = false;
        whenAtTop(navigate);
      }
    });
  };

  // A page change that loads the whole page while the menu shows its choice (page-reveal.ts): the new page opens
  // under the menu's circles, and they shrink back to the button as they do here (the reveal below).
  useEffect(
    () =>
      provideReveal(() => {
        const btn = button.current?.getBoundingClientRect();
        if (phaseRef.current !== "selecting" || !btn) return null;
        const g = menuGeometry(
          { right: btn.right, top: btn.top },
          screenOf(white.current),
        );
        const landscape = window.matchMedia(LANDSCAPE_QUERY).matches;
        const t = menuTracks(menuRows("selectReverse", landscape), g);
        // The reveal may have set off here already (the router put the new page in before it found it must load the
        // whole page): it goes on from where it is.
        const at = Math.max(0, Number(running.current[0]?.currentTime ?? 0));
        const track = (name: string, keyframes: Keyframe[]) => ({
          pseudo: `::view-transition-old(${name})`,
          keyframes,
          duration: t.duration,
          delay: -at,
        });
        return {
          kind: "menu",
          names: [
            [pink.current, "bbl-menu-pink"],
            [white.current, "bbl-menu-white"],
            [items.current, "bbl-menu-items"],
            [social.current, "bbl-menu-social"],
            [document.querySelector("[data-header-bar]"), "bbl-header-bar"],
            [button.current, "bbl-menu-button"],
          ],
          tracks: [
            track("bbl-menu-pink", t.pink),
            track("bbl-menu-white", t.white),
            track("bbl-menu-items", t.menu),
            track("bbl-menu-social", t.social),
          ],
          arrow: { keyframes: t.arrow, duration: t.duration, delay: -at },
        };
      }),
    [],
  );

  // The reveal starts at 300 ms, or as soon as the new route has rendered if that takes longer.
  useEffect(() => {
    if (!reveal?.navStarted || !reveal.holdDone || isPending) return;
    // A state transition that starts the reveal animation once.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReveal(null);
    void playPart("selectReverse").then(() => {
      if (phaseRef.current !== "selecting") return;
      focusNext.current = "main";
      go("closed");
    });
  }, [reveal, isPending, playPart]);

  // Back closes only the menu; Esc closes it; a restored page (bfcache) shows it closed.
  useEffect(() => {
    const onPop = () => {
      const after = ignorePop.current;
      if (after) {
        ignorePop.current = null;
        after();
        return;
      }
      if (historyPushed.current) close(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted && phaseRef.current !== "closed") {
        stopAll();
        historyPushed.current = false;
        go("closed");
      }
    };
    // Rotation / resize: the static open state needs nothing; a running animation snaps to its end;
    // at 1120 px and wider the menu closes at once (A§3.4).
    const onResize = () => {
      if (phaseRef.current === "closed") return;
      for (const a of running.current) a.finish();
      if (window.innerWidth >= DESKTOP_MIN) {
        stopAll();
        dropEntry();
        go("closed");
      }
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pageshow", onShow);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("resize", onResize);
    };
  }, [close, stopAll]);

  // While the menu shows: the page behind is inert and does not scroll; the logo acts as Home (A§3.4).
  const shown = phase !== "closed";
  useEffect(() => {
    if (!shown) return;
    const html = document.documentElement;
    const behind = [
      ...document.querySelectorAll<HTMLElement>(
        "[data-page-content], [data-skip-link]",
      ),
    ];
    html.style.overflow = "hidden";
    // Fixed bars of the page (the checkout summary, My order) step aside while the menu shows (CSS: [data-menu-open]).
    html.dataset.menuOpen = "";
    behind.forEach((el) => (el.inert = true));
    const onLogo = (e: Event) => {
      const link = (e.target as Element).closest?.("[data-home-link]");
      if (!link || !isPlainClick(e as unknown as MouseEvent)) return;
      e.preventDefault();
      e.stopPropagation();
      select(0);
    };
    document.addEventListener("click", onLogo, true);
    return () => {
      html.style.overflow = "";
      delete html.dataset.menuOpen;
      behind.forEach((el) => (el.inert = false));
      document.removeEventListener("click", onLogo, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  // Finished animations hand over to the static state of the new phase (no flash in between).
  useLayoutEffect(() => {
    if (phase === "closed") stopAll();
    if (phase === "open") {
      stopAnimations();
      setLive(true);
      const first = items.current?.querySelector("a");
      if (first && !items.current?.contains(document.activeElement))
        first.focus();
    }
  }, [phase, stopAll, stopAnimations]);

  useEffect(() => {
    if (phase !== "closed" || !focusNext.current) return;
    const target = focusNext.current;
    focusNext.current = null;
    if (target === "button") button.current?.focus();
    else document.getElementById("main")?.focus({ preventScroll: true });
  }, [phase]);

  useEffect(() => () => stopAll(), [stopAll]);

  const expanded = phase !== "closed";
  const socials = [
    instagram?.url ? { ...instagram, kind: "instagram" as const } : null,
    facebook?.url ? { ...facebook, kind: "facebook" as const } : null,
  ].filter((s) => s !== null);

  return (
    <>
      <div
        id={MENU_ID}
        className={styles.overlay}
        data-menu-overlay
        data-state={phase}
        hidden={!expanded}
      >
        <div ref={pink} className={styles.pink} aria-hidden>
          <Ombre name="menu" />
        </div>
        <div ref={white} className={styles.white} aria-hidden />
        <div className={styles.scroller}>
          <div className={styles.content}>
            <nav aria-label="Menu" className={styles.nav}>
              <ul ref={items} className={styles.items}>
                {NAV_ITEMS.map((item, i) => (
                  <li key={item.href}>
                    <a
                      href={item.href}
                      className={`${styles.item} type-menu-item`}
                      data-pressable="row"
                      data-bold={i === bold ? "" : undefined}
                      aria-current={i === active ? "page" : undefined}
                      onClick={(e) => {
                        if (!isPlainClick(e)) return;
                        e.preventDefault();
                        select(i);
                      }}
                    >
                      <span data-pressable-content className={styles.word}>
                        {item.label}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            <div ref={social} className={styles.social}>
              {socials.length > 0 && (
                <>
                  <p className={`${styles.socialHeading} type-menu-social`}>
                    Follow our social media
                  </p>
                  <ul className={styles.socialLinks}>
                    {socials.map((s) => (
                      <li key={s.kind}>
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noopener"
                          className={`${styles.socialLink} type-social`}
                          data-pressable=""
                        >
                          {s.kind === "instagram" ? (
                            <InstagramIcon className={styles.icon} />
                          ) : (
                            <FacebookIcon className={styles.icon} />
                          )}
                          {s.label}
                          <span className="visually-hidden">
                            {" "}
                            ({s.kind === "instagram" ? "Instagram" : "Facebook"}
                            , opens in a new tab)
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      <button
        ref={button}
        type="button"
        className={styles.button}
        data-menu-button
        data-pressable=""
        data-open={expanded ? "" : undefined}
        aria-expanded={expanded}
        aria-controls={MENU_ID}
        aria-label={expanded ? "Close menu" : "Open menu"}
        onClick={() => (phaseRef.current === "closed" ? open() : close())}
      >
        <span className={`${styles.label} type-social`}>menu</span>
        <svg
          ref={arrow}
          className={styles.arrow}
          viewBox="0 0 4.0875 7.1763"
          aria-hidden
        >
          <path
            d="M0.398438 0.398438L3.6875 3.58813L0.398438 6.77783"
            fill="none"
            stroke="currentColor"
            strokeWidth="0.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </>
  );
}
