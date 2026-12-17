"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isMotionReduced } from "@/motion/reduced-motion";

/** The flight to the middle (ms); the way back. Both under 1 s (ANIMATIONS §1). */
export const LIFT_MS = 560;
export const DROP_MS = 400;
/** At most this much larger in the middle. */
const GROW = 1.12;

type Place = { x: number; y: number; s: number };

/**
 * Where a lifted box goes: the middle of the part of the screen left free — under the header, and over the on-screen
 * keyboard on a touch screen (it is not there yet: it comes once the box has landed, so its room is kept from the
 * start; once it is up, the box follows what it really leaves).
 */
export function liftTarget(
  box: DOMRect,
  screen: {
    width: number;
    height: number;
    top: number;
    /** What the visible part of the page is (visualViewport) once the keyboard is up. */
    seen?: { top: number; height: number };
    touch: boolean;
  },
): Place {
  const portrait = screen.height >= screen.width;
  const keyboard = screen.touch ? screen.height * (portrait ? 0.36 : 0.5) : 0;
  const top = Math.max(screen.top, screen.seen?.top ?? 0) + 16;
  let bottom = screen.height - keyboard - 16;
  if (screen.seen && screen.seen.height < screen.height * 0.9)
    bottom = Math.min(
      bottom + keyboard,
      screen.seen.top + screen.seen.height - 16,
    );
  const room = Math.max(bottom - top, 80);
  const s = Math.max(
    Math.min(GROW, (screen.width - 48) / box.width, room / box.height),
    0.6,
  );
  return {
    x: screen.width / 2 - (box.left + box.width / 2),
    y: top + room / 2 - (box.top + box.height / 2),
    s,
  };
}

/**
 * A text box that is lifted to the middle before it is written in (Bohoka 2026-12-17): pressed, it plays its press
 * (ANIM-05), then flies to the middle of the free screen — in one soft glide — a little larger, the page fading behind it; only then the field takes the focus (and a tablet's keyboard
 * comes). Escape, a tap beside it or leaving the field puts it back. Keyboard focus lifts it too. Reduced motion: at
 * once. `transform` on the way, `translate` and `scale` at rest.
 */
export function useLift(
  box: React.RefObject<HTMLElement | null>,
  field: React.RefObject<HTMLTextAreaElement | null>,
) {
  const [lifted, setLifted] = useState(false);
  const place = useRef<Place | null>(null);
  const run = useRef<Animation | null>(null);

  const settle = (el: HTMLElement, p: Place | null) => {
    el.style.translate = p ? `${p.x}px ${p.y}px` : "";
    el.style.scale = p ? `${p.s}` : "";
    el.style.rotate = "";
  };

  const lift = useCallback(
    (focused = false) => {
      const el = box.current;
      if (!el || place.current) return;
      const r = el.getBoundingClientRect();
      const header = document
        .querySelector("[data-site-header]")
        ?.getBoundingClientRect();
      const vv = window.visualViewport;
      const p = liftTarget(r, {
        width: document.documentElement.clientWidth,
        height: window.innerHeight,
        top: Math.max(header?.bottom ?? 0, 0),
        seen: vv ? { top: vv.offsetTop, height: vv.height } : undefined,
        touch: matchMedia("(pointer: coarse)").matches,
      });
      place.current = p;
      setLifted(true);
      document.documentElement.dataset.lifted = "";
      const typeIn = () => {
        if (!focused) field.current?.focus({ preventScroll: true });
      };
      if (isMotionReduced()) {
        settle(el, p);
        return typeIn();
      }
      // One continuous glide (Bohoka 2026-12-17: the wobbling jelly flight read as jumping on a phone): a single
      // `transform` animation from wherever the press left it, a soft overshoot and settle in one easing curve.
      // `transform` (not translate/scale) so every browser, iOS Safari included, runs it on the compositor.
      const from = getComputedStyle(el).transform;
      run.current?.cancel();
      run.current = el.animate(
        [
          {
            transform: from === "none" ? "translate(0px, 0px) scale(1)" : from,
          },
          { transform: `translate(${p.x}px, ${p.y}px) scale(${p.s})` },
        ],
        {
          duration: LIFT_MS,
          easing: "cubic-bezier(0.3, 1.18, 0.5, 1)",
          fill: "forwards",
        },
      );
      run.current.finished.then(
        () => {
          settle(el, p);
          run.current?.cancel();
          run.current = null;
          typeIn();
        },
        () => {},
      );
    },
    [box, field],
  );

  const drop = useCallback(() => {
    const el = box.current;
    const p = place.current;
    if (!el || !p) return;
    place.current = null;
    setLifted(false);
    delete document.documentElement.dataset.lifted;
    run.current?.cancel();
    run.current = null;
    settle(el, null);
    if (document.activeElement === field.current) field.current?.blur();
    if (isMotionReduced()) return;
    run.current = el.animate(
      [
        { transform: `translate(${p.x}px, ${p.y}px) scale(${p.s})` },
        { transform: "translate(0px, 0px) scale(1)" },
      ],
      { duration: DROP_MS, easing: "cubic-bezier(0.3, 0, 0.2, 1)" },
    );
  }, [box, field]);

  // The keyboard came up (or went): the lifted box stays in what is left of the screen.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!lifted || !vv) return;
    let wait = 0;
    let moving: Animation | null = null;
    const follow = () => {
      const el = box.current;
      const p = place.current;
      if (!el || !p || run.current) return;
      const drawn = getComputedStyle(el);
      const at = { translate: drawn.translate, scale: drawn.scale };
      moving?.cancel();
      el.style.translate = "";
      el.style.scale = "";
      const q = liftTarget(el.getBoundingClientRect(), {
        width: document.documentElement.clientWidth,
        height: window.innerHeight,
        top: Math.max(
          document.querySelector("[data-site-header]")?.getBoundingClientRect()
            .bottom ?? 0,
          0,
        ),
        seen: { top: vv.offsetTop, height: vv.height },
        touch: false,
      });
      if (Math.abs(q.y - p.y) < 4 && Math.abs(q.s - p.s) < 0.02) {
        settle(el, p);
        return;
      }
      place.current = q;
      settle(el, q);
      if (!isMotionReduced())
        moving = el.animate(
          [at, { translate: `${q.x}px ${q.y}px`, scale: `${q.s}` }],
          { duration: 320, easing: "cubic-bezier(0.3, 0, 0.2, 1)" },
        );
    };
    // The keyboard comes in many small steps: move once, after it has settled, in one glide.
    const soon = () => {
      clearTimeout(wait);
      wait = window.setTimeout(follow, 140);
    };
    vv.addEventListener("resize", soon);
    vv.addEventListener("scroll", soon);
    return () => {
      clearTimeout(wait);
      vv.removeEventListener("resize", soon);
      vv.removeEventListener("scroll", soon);
    };
  }, [lifted, box]);

  useEffect(() => {
    if (!lifted) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") drop();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [lifted, drop]);

  // Leaving the page (or the step) with it lifted: nothing stays faded.
  useEffect(
    () => () => {
      delete document.documentElement.dataset.lifted;
    },
    [],
  );

  return { lifted, lift, drop };
}
