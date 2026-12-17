"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { buttonClasses } from "@/components/ui/button";
import { isMotionReduced } from "@/motion/reduced-motion";
import styles from "./next-button.module.css";

/** What the button says while something the step needs is missing (Bohoka 2026-12-17: playful, short). */
export const WAIT_WORDS = "fill me in first!";

/** The button's shake when pressed too early (ms); the step opens its missing blank once it is over. */
export const SHAKE_MS = 420;
/** Once the last answer is in, the button turns into a little spinning ring this long (ms)… */
export const LOAD_MS = 500;
/** …then the tick holds this long, then the step's own words come (ms). */
export const TICK_MS = 900;
/** The pill's width follows its words, as a soft jelly: past the new width, back, and settled (ms). */
export const MORPH_MS = 700;

/**
 * A damped spring from 0 to 1 (a little past it and back), sampled: `p` the progress, `v` its speed (−1…1, the
 * fastest moment = 1). The pill's jelly (Bohoka 2026-12-17: „folyékonyan … zseli állaga”): reused wherever a button
 * changes size.
 */
export function jelly(samples = 28) {
  const zeta = 0.68; // (0.5 wobbled twice: read as a jump on a phone)
  const omega = 15; // rad per second of the motion's own time (0.7 s)
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  const at = (t: number) =>
    1 -
    Math.exp(-zeta * omega * t) *
      (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t));
  const out: { p: number; v: number }[] = [];
  const secs = MORPH_MS / 1000;
  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * secs;
    out.push({
      p: i === samples ? 1 : at(t),
      v: (at(t + 0.004) - at(t)) / 0.004,
    });
  }
  const top = Math.max(...out.map((o) => Math.abs(o.v)));
  return out.map((o, i) => ({
    p: o.p,
    v: i === 0 || i === samples ? 0 : o.v / top,
    offset: i / samples,
  }));
}

type Face = "wait" | "load" | "tick" | "go" | "busy";

/**
 * A step's button (Bohoka 2026-12-17). While the step still needs an answer it says “fill me in first!”, and pressed
 * it shakes once (`onWait`: the step then opens what is missing). The moment the last answer is in, the pill draws
 * in to a circle with a little ring spinning in it (half a second), then a tick, then the step's own words; the pill
 * grows or shrinks to each of them (Bohoka 2026-12-17). Transform and opacity
 * only: the pill is drawn as two round ends and a middle that move and stretch (its real width changes at once).
 * Reduced motion: no shake, no tick, the words change at once.
 */
export function NextButton({
  ready,
  children,
  onGo,
  onWait,
  onShake,
  onEarly,
  busy = false,
  busyLabel,
}: {
  ready: boolean;
  /** The step's own words. */
  children: string;
  onGo: () => void;
  /** Pressed too early: once the shake is over (the step opens what is missing). */
  onWait: () => void;
  /** Pressed too early: at once, as the button starts shaking. */
  onShake?: () => void;
  /** Pressed while not ready: first asked whether the step can go on after all (true: no shake, no wait). */
  onEarly?: () => boolean;
  /** Waiting for something before going on (pictures still uploading, UI-03). */
  busy?: boolean;
  busyLabel?: string;
}) {
  const [face, setFace] = useState<Face>(ready ? "go" : "wait");
  const [was, setWas] = useState(ready);
  /** Pressed and not yet let go: the face holds still, so the press is not lost (a box left by this very press may
   *  make the step ready under the finger; the click then goes on). */
  const [held, setHeld] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const ends = useRef<(HTMLSpanElement | null)[]>([]);
  const pill = useRef<HTMLSpanElement>(null);
  const width = useRef<number | null>(null);
  /** The morph under way: its runs, where it started and how wide it was going (a new one starts where it is). */
  const morph = useRef<{
    runs: (Animation | undefined)[];
    from: number;
    to: number;
    curve: { p: number; offset: number }[];
  } | null>(null);
  const timer = useRef(0);
  const [leaving, setLeaving] = useState<{ face: Face; n: number } | null>(
    null,
  );
  const shown: Face = busy ? "busy" : face;
  const [prev, setPrev] = useState<Face>(shown);

  // The answers changed: the tick on the way in, the waiting words on the way out.
  if (ready !== was && !held) {
    setWas(ready);
    setFace(ready ? (isMotionReduced() ? "go" : "load") : "wait");
  }
  if (shown !== prev) {
    setPrev(shown);
    if (!isMotionReduced())
      setLeaving((l) => ({ face: prev, n: (l?.n ?? 0) + 1 }));
  }

  useEffect(() => {
    if (face !== "load" && face !== "tick") return;
    timer.current = window.setTimeout(
      () => setFace(face === "load" ? "tick" : "go"),
      face === "load" ? LOAD_MS : TICK_MS,
    );
    return () => clearTimeout(timer.current);
  }, [face]);

  // The pill follows its words: the ends move from where they were, the middle stretches between them (the button
  // stands centred, so each end moves half the change).
  useLayoutEffect(() => {
    const el = button.current;
    if (!el) return;
    const now = el.offsetWidth;
    // (the pill's ends are as high as the button, its border included)
    el.style.setProperty("--h", `${el.offsetHeight}px`);
    let old = width.current;
    width.current = now;
    const midNow = Math.max(ends.current[1]?.offsetWidth ?? 2, 1);
    if (old === null || isMotionReduced() || Math.abs(old - now) < 0.5) return;
    // A morph still under way (the faces come quicker than 0.7 s): the new one starts from the width drawn now, so
    // nothing snaps.
    const going = morph.current;
    if (going) {
      const t = Number(going.runs[0]?.currentTime ?? MORPH_MS) / MORPH_MS;
      if (t < 1) {
        const i = going.curve.findIndex((c) => c.offset >= t);
        const a = going.curve[Math.max(i - 1, 0)];
        const b = going.curve[Math.max(i, 0)];
        const f =
          b.offset > a.offset ? (t - a.offset) / (b.offset - a.offset) : 1;
        old = going.from + (going.to - going.from) * (a.p + (b.p - a.p) * f);
      }
      going.runs.forEach((a) => a?.cancel());
      morph.current = null;
      if (Math.abs(old - now) < 0.5) return;
    }
    const h = el.offsetHeight;
    // The ends move from where they were, past their new place and back; the middle stretches between them; the
    // whole pill squashes a little as it widens (stretches up as it narrows) by its speed: a jelly.
    const change = now - old;
    // Each moment's width (past the new one and back); under a circle the ends never cross: the circle itself is
    // pressed narrower instead.
    const curve = jelly(40).map(({ p, v, offset }) => {
      const w = old + change * p;
      const drawn = Math.max(w, h);
      return {
        offset,
        p,
        v,
        shift: (now - drawn) / 2,
        drawn,
        narrow: w / drawn,
      };
    });
    const [l, mid, r] = ends.current;
    const timing = { duration: MORPH_MS, easing: "linear" };
    const squash = Math.min(0.14, Math.abs(change) / 900 + 0.05);
    const k = Math.sign(change) * squash;
    const runs = [
      l?.animate(
        curve.map(({ offset, shift }) => ({
          offset,
          transform: `translateX(${shift}px)`,
        })),
        timing,
      ),
      r?.animate(
        curve.map(({ offset, shift }) => ({
          offset,
          transform: `translateX(${-shift}px)`,
        })),
        timing,
      ),
      mid?.animate(
        curve.map(({ offset, shift }) => ({
          offset,
          transform: `translateX(${shift}px) scaleX(${Math.max(
            (midNow - 2 * shift) / midNow,
            0.01,
          )})`,
        })),
        timing,
      ),
      pill.current?.animate(
        curve.map(({ offset, v, narrow }) => ({
          offset,
          transform: `scale(${narrow * (1 + k * 0.4 * v)}, ${1 - k * v})`,
        })),
        timing,
      ),
    ];
    morph.current = { runs, from: old, to: now, curve };
    runs[0]?.finished.then(
      () => {
        if (morph.current?.runs === runs) morph.current = null;
      },
      () => {},
    );
  }, [shown]);

  const shaking = useRef(0);
  useEffect(
    () => () => {
      morph.current?.runs.forEach((a) => a?.cancel());
      clearTimeout(timer.current);
      clearTimeout(shaking.current);
    },
    [],
  );

  const press = () => {
    setHeld(false);
    if (busy) return;
    if (ready) return onGo();
    if (onEarly?.()) return;
    if (isMotionReduced()) return onWait();
    onShake?.();
    // (translate and rotate, not transform: the press, ANIM-07, keeps the transform)
    button.current?.animate(
      [
        { translate: "0", rotate: "0deg" },
        { translate: "-9px", rotate: "-2deg", offset: 0.15 },
        { translate: "8px", rotate: "1.5deg", offset: 0.35 },
        { translate: "-6px", rotate: "-1deg", offset: 0.55 },
        { translate: "3px", rotate: "0deg", offset: 0.75 },
        { translate: "0", rotate: "0deg" },
      ],
      { duration: SHAKE_MS, easing: "ease-in-out" },
    );
    clearTimeout(shaking.current);
    shaking.current = window.setTimeout(onWait, SHAKE_MS);
  };

  return (
    <button
      ref={button}
      type="button"
      className={`${buttonClasses({})} ${styles.button}`}
      data-pressable
      data-face={shown}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      onPointerDown={() => {
        setHeld(true);
        // (let go anywhere: the click frees it; on a tablet the click comes a little after the finger lifts)
        const release = () => window.setTimeout(() => setHeld(false), 500);
        window.addEventListener("pointerup", release, { once: true });
        window.addEventListener("pointercancel", release, { once: true });
      }}
      onClick={press}
    >
      <span ref={pill} className={styles.pill} aria-hidden>
        <span ref={(e) => void (ends.current[0] = e)} />
        <span ref={(e) => void (ends.current[1] = e)} />
        <span ref={(e) => void (ends.current[2] = e)} />
      </span>
      {leaving && (
        <span
          key={leaving.n}
          className={`${styles.face} ${styles.leaving}`}
          aria-hidden
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget) setLeaving(null);
          }}
        >
          <Words face={leaving.face} go={children} busy={busyLabel} />
        </span>
      )}
      <span
        key={shown}
        className={styles.face}
        data-enter={leaving ? shown : undefined}
      >
        <Words face={shown} go={children} busy={busyLabel} />
      </span>
    </button>
  );
}

function Words({ face, go, busy }: { face: Face; go: string; busy?: string }) {
  if (face === "load")
    return (
      <>
        <span className={styles.ring} aria-hidden />
        <span className="visually-hidden">All filled in. {go}</span>
      </>
    );
  if (face === "tick")
    return (
      <>
        <span className={styles.tick} aria-hidden>
          <Tick />
        </span>
        <span className="visually-hidden">All filled in. {go}</span>
      </>
    );
  if (face === "busy")
    return (
      <>
        <span className={styles.spinner} aria-hidden />
        <span>{busy ?? go}</span>
      </>
    );
  return <span>{face === "wait" ? WAIT_WORDS : go}</span>;
}

/** The hand-drawn tick of a finished button (as button.tsx's DoneTick). */
function Tick() {
  return (
    <svg viewBox="-10 -12 22 21" focusable="false">
      <path
        fill="currentColor"
        d="M-9 1-7-3-5-2-2.5 1.5 2-4 4-7 8-11 11-11 10-8 6-3 3 2 0 7-3 8-5 6-7 4Z"
      />
    </svg>
  );
}
