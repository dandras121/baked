"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type ReactNode,
} from "react";
import { SliderIndicator } from "@/components/ui/slider-indicator";
import { HERO, nextSlide } from "@/lib/hero";
import { isMotionReduced } from "@/motion/reduced-motion";
import styles from "./hero.module.css";

const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReduced(onChange: () => void) {
  const mql = window.matchMedia(REDUCE_QUERY);
  mql.addEventListener("change", onChange);
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-motion"],
  });
  return () => {
    mql.removeEventListener("change", onChange);
    observer.disconnect();
  };
}

/**
 * The hero slider (UI-06): every N s the next slide fades in above the current one (400 ms ease); the
 * one underneath stays fully opaque and is dropped at the end. Pauses while the mouse rests on one of its
 * controls (the dashes, the pause button, a button or link on a slide; Bohoka 2026-12-11, 1A) or while
 * something inside has keyboard focus, and with the pause button; never advances with reduced motion.
 * Dashes (ANIM-10) and a swipe (touch) choose a slide and restart the timer. With one slide: no controls.
 */
export function HeroSlider({ slides }: { slides: ReactNode[] }) {
  const count = slides.length;
  const [active, setActive] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const reduced = useSyncExternalStore(
    subscribeReduced,
    isMotionReduced,
    () => false,
  );
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);

  // The mouse on a control and keyboard focus pause the slides (the mouse anywhere else on the slides does
  // not: Bohoka 2026-12-11, 1A); both are worked out again on every move, scroll, tap and tab change, so a missed "pointer left" (the page scrolled away under a still cursor, a dialog on top, the cursor
  // out of the window) can never stop the slides for good (Bohoka 2026-12-11).
  useEffect(() => {
    if (count < 2) return;
    const last = { x: -1, y: -1 };
    const within = () => {
      const r = root.current?.getBoundingClientRect();
      return (
        !!r &&
        last.x >= r.left &&
        last.x <= r.right &&
        last.y >= r.top &&
        last.y <= r.bottom
      );
    };
    // On a control: a dash, the pause button, or a button or link on the slide (not the empty slide around them).
    const onControl = (target: EventTarget | null) => {
      const box = root.current;
      if (!box || !(target instanceof Element) || !box.contains(target))
        return false;
      const control = target.closest(
        "a, button, [role=button], [data-pressable]",
      );
      return !!control && box.contains(control) && within();
    };
    const onMove = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      last.x = e.clientX;
      last.y = e.clientY;
      setHovered(onControl(e.target));
    };
    const onOut = (e: globalThis.PointerEvent) => {
      if (!e.relatedTarget) {
        last.x = last.y = -1;
        setHovered(false);
      }
    };
    const onScroll = () =>
      setHovered(
        last.x >= 0 && onControl(document.elementFromPoint(last.x, last.y)),
      );
    const away = () => {
      last.x = last.y = -1;
      setHovered(false);
    };
    const onHidden = () => {
      if (document.visibilityState === "hidden") away();
    };
    const onFocusChange = () => {
      const a = document.activeElement;
      setFocused(
        !!a && !!root.current?.contains(a) && a.matches(":focus-visible"),
      );
    };
    // A tap or click is not keyboard focus: it never keeps the slides paused.
    const onDown = () => setFocused(false);
    let focusTimer = 0;
    const onFocusOut = () => {
      window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(onFocusChange);
    };
    const opts = { capture: true, passive: true } as const;
    document.addEventListener("pointermove", onMove, opts);
    document.addEventListener("pointerover", onMove, opts);
    document.addEventListener("pointerout", onOut, opts);
    document.addEventListener("pointerdown", onDown, opts);
    document.addEventListener("focusin", onFocusChange);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("scroll", onScroll, opts);
    window.addEventListener("blur", away);
    window.addEventListener("pageshow", away);
    return () => {
      document.removeEventListener("pointermove", onMove, opts);
      document.removeEventListener("pointerover", onMove, opts);
      document.removeEventListener("pointerout", onOut, opts);
      document.removeEventListener("pointerdown", onDown, opts);
      document.removeEventListener("focusin", onFocusChange);
      document.removeEventListener("focusout", onFocusOut);
      window.clearTimeout(focusTimer);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("scroll", onScroll, opts);
      window.removeEventListener("blur", away);
      window.removeEventListener("pageshow", away);
    };
  }, [count]);

  const show = useCallback(
    (next: number) => {
      if (next === active) return;
      setLeaving(isMotionReduced() ? null : active);
      setActive(next);
    },
    [active],
  );

  // The crossfade: the incoming slide is on top and fades 0 → 1; the outgoing one leaves at the end.
  useLayoutEffect(() => {
    if (leaving === null) return;
    const el = slideRefs.current[active];
    if (!el) return;
    const fade = el.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: HERO.crossfadeMs,
      easing: HERO.easing,
    });
    fade.onfinish = () => setLeaving(null);
    return () => fade.cancel();
  }, [active, leaving]);

  const autoplay = count > 1 && playing && !hovered && !focused && !reduced;
  useEffect(() => {
    if (!autoplay) return;
    const timer = window.setTimeout(
      () => show(nextSlide(active, count)),
      HERO.intervalMs,
    );
    return () => window.clearTimeout(timer);
  }, [autoplay, active, count, show]);

  if (count < 2) {
    return (
      <div className={styles.slider}>
        <div className={styles.stage}>
          <div className={styles.slide}>{slides[0]}</div>
        </div>
      </div>
    );
  }

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse") return;
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onPointerUp = (e: PointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < HERO.swipePx || Math.abs(dx) < Math.abs(dy)) return;
    show(nextSlide(active, count, dx < 0 ? 1 : -1));
  };

  return (
    <div
      className={styles.slider}
      role="region"
      aria-roledescription="carousel"
      aria-label="Highlights"
      data-hero-slider
      data-autoplay={autoplay ? "" : undefined}
      ref={root}
    >
      <div
        className={styles.stage}
        aria-live={autoplay ? "off" : "polite"}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (swipe.current = null)}
      >
        {slides.map((slide, i) => {
          const state =
            i === active ? "active" : i === leaving ? "leaving" : "hidden";
          return (
            <div
              key={i}
              ref={(el) => {
                slideRefs.current[i] = el;
              }}
              className={styles.slide}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              data-state={state}
              aria-hidden={i === active ? undefined : true}
              inert={i !== active}
            >
              {slide}
            </div>
          );
        })}
      </div>
      <div className={styles.controls}>
        <SliderIndicator
          count={count}
          active={active}
          onSelect={show}
          label={(i, n) => `Slide ${i + 1} of ${n}`}
          align="left"
        />
        <button
          type="button"
          className={`${styles.pause} hit-44`}
          data-pressable
          aria-label={playing ? "Pause the slides" : "Play the slides"}
          onClick={() => setPlaying((p) => !p)}
        >
          {playing ? (
            <svg viewBox="0 0 10 10" aria-hidden>
              <rect x="1.5" y="1" width="2.2" height="8" rx="0.8" />
              <rect x="6.3" y="1" width="2.2" height="8" rx="0.8" />
            </svg>
          ) : (
            <svg viewBox="0 0 10 10" aria-hidden>
              <path d="M2.2 1.2 8.6 5 2.2 8.8Z" />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}
