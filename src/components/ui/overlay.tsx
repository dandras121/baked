"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import data from "@/motion/keyframes.json";
import { overlayKind } from "@/motion/input-type";
import { POP } from "@/motion/pop";
import { isMotionReduced } from "@/motion/reduced-motion";
import styles from "./overlay.module.css";

const m = data.surfaceMotion;

/** No motion: reduced motion, or the admin (no motion beyond focus and hover states, SITE-FLOWS §9.1, Decided D10). */
const still = (el: Element | null | undefined) =>
  isMotionReduced() || !!el?.closest("[data-no-motion]");
// The sheet curve (ANIM-13): a short drag springs back with it.
const EASE_SHEET = "cubic-bezier(0.32, 0.72, 0, 1)";
const SWIPE_FRACTION = m.sheet.swipeCloseFraction; // a third of the sheet
const FLICK_PX_PER_MS = 0.5; // a fast flick closes too (Proposal)
/**
 * The sheet's full drop, in pixels (its own height), so the start and end of the slide are exact numbers.
 * The jump on iPhones (Bohoka's videos, 2026-12-10/11) came from the modal scrolling itself to the focused button
 * while the panel waited below the screen; the modal now clips instead (overlay.module.css) and never scrolls.
 */
/** How far the floating shadow reaches above the panel's top edge (--shadow-float), so it is below the screen too. */
const SHADOW_PX = 32;
const below = (panel: HTMLElement) => {
  // The sheet floats a little above the screen's bottom edge (Bohoka 2026-12-13): the drop covers that gap and the
  // shadow too, so nothing of it shows while it waits below.
  const box = panel.offsetParent as HTMLElement | null;
  const gap = box ? box.clientHeight - panel.offsetTop - panel.offsetHeight : 0;
  return `translateY(${panel.offsetHeight + Math.max(0, gap) + SHADOW_PX}px)`;
};
/**
 * The way in starts only once the open modal has been drawn twice. Its first frame (the blurred veil over the whole
 * screen) can take long to draw; a motion started with it ran on unseen and the panel appeared in place. Meanwhile
 * the panel waits out of sight and the veil is clear; a timing-only animation on the dialog covers the wait, so
 * anyone waiting for the motion to end waits for the pop too.
 */
const HOLD_FRAMES = 2;
const HOLD_MAX_MS = 500;

type OverlayProps = {
  open: boolean;
  /** Esc, scrim, swipe down or an action asked to close; the parent sets open = false. */
  onClose: () => void;
  /** Text; a node only to set a glyph apart (the bespoke popups' upright question mark). */
  title: ReactNode;
  description?: ReactNode;
  /** A small line over the title (e.g. “BBL-2026-0203 · Mairi Sinclair”, 1607:10918). */
  eyebrow?: ReactNode;
  /** The buttons; the first one gets the focus. */
  children: ReactNode;
  /** Where the focus goes on close; by default back to the opener. */
  returnFocus?: () => HTMLElement | null;
  /** Force a kind (tests, previews); by default it follows the input (RESPONSIVE §1). */
  kind?: "dialog" | "sheet";
  /** Own layout for a panel that is more than a confirm (e.g. the cookie settings). */
  classNames?: {
    panel?: string;
    title?: string;
    description?: string;
    body?: string;
  };
};

type Part = { panel: HTMLElement; scrim: HTMLElement };

function current(el: HTMLElement) {
  const cs = getComputedStyle(el);
  return {
    transform: cs.transform === "none" ? "none" : cs.transform,
    opacity: cs.opacity,
  };
}

/**
 * Dialog (pops in, src/motion/pop.ts, Bohoka 2026-12-16; ANIM-12 160 ms out) and bottom sheet (slides up past its
 * place and settles, pop.ts; ANIM-13 240 ms down; swipe down to close). A modal <dialog> in the browser's top layer: the page behind is inert (focus stays inside),
 * Esc closes, the page does not scroll, and focus goes back to the opener (SITE-FLOWS §0.6).
 */
/** The page scrolls again once no overlay is open any more (two can be open, e.g. a confirm over a sheet). */
function releaseScroll() {
  if (!document.querySelector("dialog[data-overlay][open]"))
    delete document.documentElement.dataset.overlayOpen;
}

export function Overlay({
  open,
  onClose,
  title,
  description,
  eyebrow,
  children,
  kind: forced,
  classNames = {},
  returnFocus,
}: OverlayProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const returnTo = useRef(returnFocus);
  useEffect(() => {
    returnTo.current = returnFocus;
  });
  const [kind, setKind] = useState<"dialog" | "sheet">(forced ?? "dialog");
  const [mounted, setMounted] = useState(open);
  const [seenOpen, setSeenOpen] = useState(false);
  const titleId = useId();
  const descId = useId();

  // The kind is chosen while rendering, the moment it opens, so the very first frame already has the sheet (or
  // dialog) layout. Chosen later, the way in started on the centred dialog layout and iOS Safari kept that offset
  // until the animation ended: the sheet rose in mid-screen, then jumped to the bottom (Bohoka 2026-12-10).
  if (open !== seenOpen) {
    setSeenOpen(open);
    if (open) {
      if (!mounted) setMounted(true);
      const which =
        forced ??
        (typeof window === "undefined"
          ? "dialog"
          : overlayKind(window.innerWidth));
      if (which !== kind) setKind(which);
    }
  }

  // Leaving the page while it is open (a link inside it, Back, or the page being hidden by the router): close the
  // modal and give the page its scrolling back, or the page stays frozen and clicks can go nowhere.
  const shown = useRef<HTMLDialogElement | null>(null);
  const latest = useRef({ open, onClose });
  useEffect(() => {
    latest.current = { open, onClose };
  });
  useEffect(() => {
    // Back on a page the router had hidden: a panel that was left open is closed now, so tell the parent — or
    // the next press (open = true again) would change nothing.
    if (latest.current.open && !ref.current?.open) latest.current.onClose();
    return () => {
      if (shown.current?.open) shown.current.close();
      releaseScroll();
    };
  }, []);

  const parts = (): Part | null =>
    panelRef.current && scrimRef.current
      ? { panel: panelRef.current, scrim: scrimRef.current }
      : null;

  const hold = useRef<Animation | null>(null);
  const animateIn = useCallback(
    (p: Part, which: "dialog" | "sheet", dialog: HTMLDialogElement) => {
      if (still(p.panel)) return;
      // The pop (src/motion/pop.ts) starts only once the open modal has been drawn twice; until then the panel
      // waits out of sight (the dialog clear, the sheet below the screen) and the veil is clear.
      const wait0 = (): Keyframe => ({
        transform:
          which === "sheet"
            ? below(p.panel)
            : (POP.dialog.keyframes[0].transform as string),
        opacity: which === "sheet" ? "1" : "0",
      });
      const rest = wait0();
      p.panel.style.transform = rest.transform as string;
      p.panel.style.opacity = rest.opacity as string;
      p.scrim.style.opacity = "0";
      const wait = dialog.animate(
        [{ "--overlay-hold": "0" }, { "--overlay-hold": "1" }] as Keyframe[],
        { duration: HOLD_MAX_MS },
      );
      hold.current = wait;
      const pop = () => {
        if (hold.current !== wait) return; // closed meanwhile, or already started
        hold.current = null;
        wait.cancel();
        p.panel.style.transform = "";
        p.panel.style.opacity = "";
        p.scrim.style.opacity = "";
        if (which === "sheet") {
          p.panel.animate(POP.sheet.keyframes(below(p.panel)), {
            duration: POP.sheet.ms,
          });
        } else {
          p.panel.animate(POP.dialog.keyframes, { duration: POP.dialog.ms });
          p.panel.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: POP.dialog.fadeMs,
            easing: m.easeOut,
          });
        }
        p.scrim.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: POP.scrimMs,
          easing: m.easeOut,
        });
      };
      let frames = 0;
      const tick = () => {
        if (++frames >= HOLD_FRAMES) pop();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      wait.onfinish = pop; // a page that draws no frames (hidden tab) still opens
    },
    [],
  );

  // Open: show the modal in the kind chosen above (already in the DOM), play the way in.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog || dialog.open) return;
    opener.current = document.activeElement;
    document.documentElement.dataset.overlayOpen = "";
    dialog.showModal();
    shown.current = dialog;
    const p = parts();
    if (p) animateIn(p, kind, dialog);
  }, [open, mounted, kind, animateIn]);

  // Close: play the way out from where it is, then close the modal and give the focus back.
  useEffect(() => {
    const dialog = ref.current;
    if (open || !dialog?.open) return;
    const p = parts();
    const finish = () => {
      dialog.close();
      releaseScroll();
      const target = returnTo.current
        ? returnTo.current()
        : (opener.current as HTMLElement | null);
      target?.focus?.({ preventScroll: true });
      setMounted(false);
    };
    // Closed while the sheet still waited below the screen: it never comes up.
    if (hold.current) {
      hold.current.onfinish = null;
      hold.current.cancel();
      hold.current = null;
    }
    if (!p || still(p.panel)) {
      if (p) {
        p.panel.style.transform = "";
        p.panel.style.opacity = "";
        p.scrim.style.opacity = "";
      }
      return finish();
    }
    for (const a of [...p.panel.getAnimations(), ...p.scrim.getAnimations()]) {
      a.commitStyles();
      a.cancel();
    }
    const from = current(p.panel);
    const to =
      kind === "dialog"
        ? { opacity: 0, transform: `scale(${m.dialog.closeScale})` }
        : { opacity: 1, transform: below(p.panel) };
    const duration = kind === "dialog" ? m.dialog.closeMs : m.sheet.closeMs;
    const out = p.panel.animate([from, to], {
      duration,
      easing: m.easeIn,
      fill: "forwards",
    });
    p.scrim.animate(
      [{ opacity: getComputedStyle(p.scrim).opacity }, { opacity: 0 }],
      { duration, easing: m.easeIn, fill: "forwards" },
    );
    out.onfinish = () => {
      p.panel.style.transform = "";
      p.panel.style.opacity = "";
      p.scrim.style.opacity = "";
      for (const a of [...p.panel.getAnimations(), ...p.scrim.getAnimations()])
        a.cancel();
      finish();
    };
  }, [open, kind]);

  // A sheet with a field rises above the on-screen keyboard (Bohoka 2026-12-17): while the visible part of the
  // screen is shorter than the page's layout (the keyboard is up), the panel's bottom sits on that visible edge.
  useEffect(() => {
    const vv = window.visualViewport;
    const panel = panelRef.current;
    if (!open || kind !== "sheet" || !vv || !panel) return;
    const fit = () => {
      const kb = Math.max(
        0,
        Math.round(window.innerHeight - vv.height - vv.offsetTop),
      );
      if (kb > 0) panel.style.setProperty("--keyboard", `${kb}px`);
      else panel.style.removeProperty("--keyboard");
    };
    fit();
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    return () => {
      vv.removeEventListener("resize", fit);
      vv.removeEventListener("scroll", fit);
      panel.style.removeProperty("--keyboard");
    };
  }, [open, kind, mounted]);

  // Swipe down on the sheet (ANIM-13).
  const drag = useRef<{
    y: number;
    t: number;
    dy: number;
    height: number;
  } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (kind !== "sheet" || e.pointerType !== "touch" || !panelRef.current)
      return;
    // Only the top strip with the grey line moves the sheet; a finger anywhere else scrolls what is under it
    // (Bohoka 2026-12-17: the cakes in My order could hardly be scrolled).
    if (!(e.target as HTMLElement).closest("[data-grab]")) return;
    drag.current = {
      y: e.clientY,
      t: e.timeStamp,
      dy: 0,
      height: panelRef.current.offsetHeight,
    };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !panelRef.current || !scrimRef.current) return;
    d.dy = Math.max(0, e.clientY - d.y);
    panelRef.current.style.transform = `translateY(${d.dy}px)`;
    scrimRef.current.style.opacity = String(1 - d.dy / d.height);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !panelRef.current || !scrimRef.current) return;
    const speed = d.dy / Math.max(1, e.timeStamp - d.t);
    if (d.dy > d.height * SWIPE_FRACTION || speed > FLICK_PX_PER_MS) {
      onClose(); // the close runs from here
      return;
    }
    const p = { panel: panelRef.current, scrim: scrimRef.current };
    p.panel.style.transform = "";
    p.scrim.style.opacity = "";
    if (!still(p.panel)) {
      p.panel.animate(
        [{ transform: `translateY(${d.dy}px)` }, { transform: "none" }],
        {
          duration: m.sheet.openMs,
          easing: EASE_SHEET,
        },
      );
    }
  };

  if (!mounted) return null;
  return (
    <dialog
      ref={ref}
      data-overlay
      className={`${styles.overlay} ${styles[kind]}`}
      data-kind={kind}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      // Never scrolled (a browser without `overflow: clip` may scroll it to the focused button): back to the top.
      onScroll={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.scrollTop = 0;
      }}
      onCancel={(e) => {
        e.preventDefault(); // Esc: run our own close
        onClose();
      }}
      // A link inside goes to another page: the panel closes on the way, so it is not found open on Back. A link
      // marked data-close-late closes it itself, once its press has played (My order's Continue).
      onClickCapture={(e) => {
        const a = (e.target as Element).closest?.("a[href]");
        if (a?.hasAttribute("data-close-late")) return;
        if (a && !e.defaultPrevented && e.button === 0) onClose();
      }}
    >
      <div ref={scrimRef} className={styles.scrim} onClick={onClose} />
      <div
        ref={panelRef}
        className={`${styles.panel} ${classNames.panel ?? ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {kind === "sheet" && (
          <span className={styles.grab} data-grab aria-hidden>
            <span className={styles.grabber} />
          </span>
        )}
        {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
        <h2 id={titleId} className={classNames.title ?? styles.title}>
          {title}
        </h2>
        {description && (
          <div
            id={descId}
            className={classNames.description ?? styles.description}
          >
            {description}
          </div>
        )}
        <div className={classNames.body ?? styles.actions}>{children}</div>
      </div>
    </dialog>
  );
}
