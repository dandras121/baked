"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isMotionReduced } from "@/motion/reduced-motion";
import { PHONE_QUERY } from "./frame";

/** At most this much larger in the middle, when the screen has the room (no on-screen keyboard: Bohoka 2026-12-25). */
export const GROW = 1.4;
/** Never smaller than this to fit above an on-screen keyboard. */
const SHRINK = 0.6;
/** The spring every move of a lifted box rides (stiffness, damping): settled in about half a second, a soft stop
 *  with no wobble; a new target (the keyboard coming or going) is taken up from where and how fast it is. */
const STIFF = 140;
const DAMP = 22;

export type Place = { x: number; y: number; s: number };

/**
 * Where a lifted box goes: the middle of the part of the screen left free — under the header and above an on-screen
 * keyboard (the visible part of the page, visualViewport, once it is up; `reserve` keeps its room before it comes,
 * on a phone) — as large as fits, up to 1.4 ×, and smaller if that is what it takes to show the whole box.
 */
export function liftTarget(
  box: { left: number; top: number; width: number; height: number },
  screen: {
    width: number;
    height: number;
    /** The header's bottom edge. */
    top: number;
    /** The visible part of the page (visualViewport). */
    seen?: { top: number; height: number };
    /** Keep room for an on-screen keyboard that is still to come. */
    reserve?: boolean;
  },
): Place {
  const seen = screen.seen ?? { top: 0, height: screen.height };
  const keyboardUp = seen.height < screen.height * 0.8;
  const top = Math.max(screen.top, seen.top) + 16;
  let bottom = seen.top + seen.height - 16;
  if (screen.reserve && !keyboardUp) {
    const portrait = screen.height >= screen.width;
    bottom = Math.min(bottom, screen.height * (portrait ? 0.6 : 0.48) - 16);
  }
  const room = Math.max(bottom - top, 80);
  const s = Math.max(
    Math.min(GROW, (screen.width - 32) / box.width, room / box.height),
    SHRINK,
  );
  return {
    x: screen.width / 2 - (box.left + box.width / 2),
    y: top + room / 2 - (box.top + box.height / 2),
    s,
  };
}

/** One step of the spring (semi-implicit Euler, small fixed steps): `at` and `v` are changed in place. */
export function springStep(at: Place, v: Place, to: Place, dt: number) {
  for (let left = dt; left > 0; left -= 1 / 240) {
    const h = Math.min(left, 1 / 240);
    for (const k of ["x", "y", "s"] as const) {
      v[k] += (-STIFF * (at[k] - to[k]) - DAMP * v[k]) * h;
      at[k] += v[k] * h;
    }
  }
}

/** Writes the box's motion styles (a plain function: the hooks hand it the element). */
function paint(
  el: HTMLElement | null | undefined,
  styles: { translate?: string; scale?: string; willChange?: string },
) {
  if (!el) return;
  if (styles.translate !== undefined) el.style.translate = styles.translate;
  if (styles.scale !== undefined) el.style.scale = styles.scale;
  if (styles.willChange !== undefined) el.style.willChange = styles.willChange;
}

const still = (at: Place, v: Place, to: Place) =>
  Math.abs(at.x - to.x) < 0.3 &&
  Math.abs(at.y - to.y) < 0.3 &&
  Math.abs(at.s - to.s) < 0.001 &&
  Math.abs(v.x) < 2 &&
  Math.abs(v.y) < 2 &&
  Math.abs(v.s) < 0.01;

/**
 * A text box lifted to the middle to be written in (Bohoka 2026-12-17, 2026-12-25). Pressed, it takes the focus at
 * once — written in straight away, a phone's or tablet's keyboard coming with the press — and glides to the middle
 * of the free screen, larger where there is room, the page fading behind it. An on-screen keyboard coming, going or
 * moving the page: the box glides on to where the whole of it shows above the keyboard. Every move is one spring,
 * taken up from where the box is and how fast it goes, so it never jumps. Escape, a tap beside it or leaving the
 * field glides it back. Reduced motion: at once. `translate` and `scale` (the press keeps `transform`).
 */
export function useLift(
  box: React.RefObject<HTMLElement | null>,
  field: React.RefObject<HTMLTextAreaElement | null>,
) {
  const [lifted, setLifted] = useState(false);
  /** Lifted (or on its way up). */
  const up = useRef(false);
  /** The box's own place when it was lifted, and the page's scroll then: the spring works in screen pixels. */
  const base = useRef<{ rect: DOMRect; scrollY: number } | null>(null);
  const at = useRef<Place>({ x: 0, y: 0, s: 1 });
  const speed = useRef<Place>({ x: 0, y: 0, s: 0 });
  const to = useRef<Place>({ x: 0, y: 0, s: 1 });
  const frame = useRef(0);

  /** Draws the box where the spring has it (the page's own scroll since the lift taken out). */
  const draw = useCallback(() => {
    const el = box.current;
    const b = base.current;
    if (!el || !b) return;
    const p = at.current;
    paint(el, {
      translate: `${p.x}px ${p.y + (window.scrollY - b.scrollY)}px`,
      scale: `${p.s}`,
    });
  }, [box]);

  const rest = useCallback(() => {
    const el = box.current;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    paint(el, { translate: "", scale: "", willChange: "" });
    base.current = null;
    at.current = { x: 0, y: 0, s: 1 };
    speed.current = { x: 0, y: 0, s: 0 };
  }, [box]);

  const run = useCallback(() => {
    if (frame.current) return;
    let last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min((t - last) / 1000, 1 / 20);
      last = t;
      // On its way back: home is its own place, wherever the page has scrolled since.
      if (!up.current && base.current)
        to.current = {
          x: 0,
          y: base.current.scrollY - window.scrollY,
          s: 1,
        };
      springStep(at.current, speed.current, to.current, dt);
      if (still(at.current, speed.current, to.current)) {
        at.current = { ...to.current };
        speed.current = { x: 0, y: 0, s: 0 };
        frame.current = 0;
        if (!up.current) return rest();
        draw();
        paint(box.current, { willChange: "" });
        return;
      }
      draw();
      frame.current = requestAnimationFrame(tick);
    };
    paint(box.current, { willChange: "translate, scale" });
    frame.current = requestAnimationFrame(tick);
  }, [draw, rest, box]);

  /** Where the box goes now (the keyboard and the visible part of the page as they are). */
  const aim = useCallback((reserve: boolean) => {
    const b = base.current;
    if (!b) return to.current;
    const vv = window.visualViewport;
    return liftTarget(b.rect, {
      width: document.documentElement.clientWidth,
      height: window.innerHeight,
      top: Math.max(
        document.querySelector("[data-site-header]")?.getBoundingClientRect()
          .bottom ?? 0,
        0,
      ),
      seen: vv ? { top: vv.offsetTop, height: vv.height } : undefined,
      reserve,
    });
  }, []);

  const lift = useCallback(
    (focused = false) => {
      const el = box.current;
      if (!el || up.current) return;
      up.current = true;
      // From a standstill, its own place; on its way back, from where it is (the spring goes on from there).
      if (!base.current) {
        base.current = {
          rect: el.getBoundingClientRect(),
          scrollY: window.scrollY,
        };
      }
      setLifted(true);
      document.documentElement.dataset.lifted = "";
      // In the press itself, so the box is written in at once and a touch screen's keyboard comes (iOS opens it only
      // for a focus inside the tap).
      if (!focused) field.current?.focus({ preventScroll: true });
      // A phone's keyboard is all but sure to come: its room is kept from the start, so the box goes there at once.
      const phone =
        matchMedia(PHONE_QUERY).matches &&
        matchMedia("(pointer: coarse)").matches;
      to.current = aim(phone);
      if (isMotionReduced()) {
        at.current = { ...to.current };
        return draw();
      }
      run();
    },
    [box, field, aim, draw, run],
  );

  const drop = useCallback(() => {
    if (!up.current) return;
    up.current = false;
    setLifted(false);
    delete document.documentElement.dataset.lifted;
    if (document.activeElement === field.current) field.current?.blur();
    to.current = {
      x: 0,
      y: (base.current?.scrollY ?? 0) - window.scrollY,
      s: 1,
    };
    if (isMotionReduced()) return rest();
    run();
  }, [field, rest, run]);

  // While it is up: the keyboard comes, goes or moves the visible part, the page scrolls under it — the box glides on
  // to where it all shows (a scroll of the page is taken out at once, so the box stays put on the screen).
  useEffect(() => {
    if (!lifted) return;
    const vv = window.visualViewport;
    const follow = () => {
      if (!up.current) return;
      to.current = aim(false);
      if (isMotionReduced()) {
        at.current = { ...to.current };
        return draw();
      }
      run();
    };
    const scrolled = () => {
      if (!frame.current) draw();
    };
    vv?.addEventListener("resize", follow);
    vv?.addEventListener("scroll", follow);
    window.addEventListener("resize", follow);
    window.addEventListener("scroll", scrolled, { passive: true });
    return () => {
      vv?.removeEventListener("resize", follow);
      vv?.removeEventListener("scroll", follow);
      window.removeEventListener("resize", follow);
      window.removeEventListener("scroll", scrolled);
    };
  }, [lifted, aim, draw, run]);

  useEffect(() => {
    if (!lifted) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") drop();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [lifted, drop]);

  // Leaving the page (or the step) with it lifted: nothing stays faded or moving.
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      delete document.documentElement.dataset.lifted;
    },
    [],
  );

  return { lifted, lift, drop };
}
