"use client";

import { useLayoutEffect, useRef } from "react";
import { isMotionReduced } from "@/motion/reduced-motion";
import { useTablet } from "./frame";

/** The arrow as drawn: its line from its end by the words to its head, the head, its tip, the box. */
type Drawing = {
  shaft: string;
  head: string;
  tip: { x: number; y: number };
  w: number;
  h: number;
};

const DRAWINGS: Record<"desktop" | "tablet", Drawing> = {
  /** Figma 1868:14844 “Line 35”, its middle line, 1 wide. */
  desktop: {
    shaft:
      "M388.844 0.432L368.987 11.958C316.05 42.683 255.839 58.635 194.633 58.148C129.754 57.631 66.067 75.586 11.011 109.915L0.499 116.469",
    head: "M4.883 117.486L0.499 116.469L1.516 112.086",
    tip: { x: 0.499, y: 116.469 },
    w: 390,
    h: 118,
  },
  /** The upright tablet's shorter arc (1905:15290 “Line 37”, the middle of its drawn outline), turned in the CSS. */
  tablet: {
    shaft:
      "M219.004 29.845L206.53 23.018C184.29 10.846 159.77 3.418 134.514 1.202C98.79 -1.932 62.93 5.477 31.373 22.513L0.5 39.179",
    head: "M4.81 40.47L0.5 39.179L1.79 34.87",
    tip: { x: 0.5, y: 39.179 },
    w: 219.244,
    h: 40.968,
  },
};

/** As the window's slide in when-step.module.css (.arrowClip): the head keeps to its edge. */
const DRAW = {
  ms: 720,
  delay: 180,
  easing: "cubic-bezier(0.45, 0, 0.3, 1)",
  /** Going: the same curve turned round, no wait (when-step.module.css). */
  back: "cubic-bezier(0.7, 0, 0.55, 1)",
};
const SAMPLES = 32;

/**
 * The hand-drawn arrow from “click it to fill it in!” to the sentence. It draws itself from the words to the sentence:
 * a window slides over the line (CSS, transform only) and the head rides the line's growing end all the way, turned
 * along it (Bohoka 2026-12-17: „a vonal elején az animáció közben is legyen ott a nyilacska, az vezesse”). The head
 * is its own drawing outside the window, moved by transform keyframes worked out from the line. Reduced motion: the
 * whole arrow is simply there.
 */
export function FillArrow({
  shown,
  clipClass,
  arrowClass,
  headClass,
}: {
  shown: boolean;
  clipClass: string;
  arrowClass: string;
  headClass: string;
}) {
  const d = DRAWINGS[useTablet() ? "tablet" : "desktop"];
  const shaft = useRef<SVGPathElement>(null);
  const head = useRef<SVGGElement>(null);
  const run = useRef<Animation | null>(null);
  const was = useRef(false);

  // (a layout effect: the head sets off in the same frame as the window's CSS slide)
  useLayoutEffect(() => {
    const line = shaft.current;
    const g = head.current;
    if (!line || !g) return;
    const before = was.current;
    was.current = shown;
    if (isMotionReduced()) {
      run.current?.cancel();
      g.style.opacity = shown ? "1" : "0";
      return;
    }
    if (shown === before) return;
    const current = run.current;
    if (current && current.playState === "running") {
      current.reverse();
      return;
    }
    current?.cancel();
    const frames = headFrames(line, d);
    // (taken back: the same frames from the end, their offsets turned round so they still rise)
    const back = [...frames]
      .reverse()
      .map((f) => ({ ...f, offset: 1 - Number(f.offset) }));
    run.current = g.animate(shown ? frames : back, {
      duration: DRAW.ms,
      delay: shown ? DRAW.delay : 0,
      easing: shown ? DRAW.easing : DRAW.back,
      fill: "both",
    });
  }, [shown, d]);

  useLayoutEffect(() => () => run.current?.cancel(), []);

  return (
    <>
      <span className={clipClass} aria-hidden data-out>
        <svg
          className={arrowClass}
          viewBox={`0 0 ${d.w} ${d.h}`}
          fill="none"
          focusable="false"
        >
          <path ref={shaft} d={d.shaft} stroke="currentColor" />
        </svg>
      </span>
      <span className={headClass} aria-hidden data-out>
        <svg
          viewBox={`0 0 ${d.w} ${d.h}`}
          fill="none"
          overflow="visible"
          focusable="false"
        >
          <g ref={head} style={{ opacity: 0 }}>
            <path
              d={d.head}
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </svg>
      </span>
    </>
  );
}

/**
 * The head's way along the line, one keyframe per even step of the window's edge (x from the right end to the tip),
 * so the same easing keeps it on the edge: at each, the point of the line under the edge and the line's heading there.
 */
function headFrames(line: SVGPathElement, d: Drawing): Keyframe[] {
  const total = line.getTotalLength();
  const at = (l: number) =>
    line.getPointAtLength(Math.min(total, Math.max(0, l)));
  /** The length along the line where it crosses x (x falls all the way along it). */
  const lengthAt = (x: number) => {
    let lo = 0;
    let hi = total;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (at(mid).x > x) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const heading = (l: number) => {
    const a = at(l - 1);
    const b = at(l + 1);
    return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  };
  const end = heading(total);
  const frames: Keyframe[] = [];
  for (let k = 0; k <= SAMPLES; k++) {
    const l = lengthAt(d.w * (1 - k / SAMPLES));
    const p = at(l);
    const turn = heading(l) - end;
    frames.push({
      offset: k / SAMPLES,
      opacity: k === 0 ? 0 : 1,
      transform: `translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px) rotate(${turn.toFixed(2)}deg) translate(${-d.tip.x}px, ${-d.tip.y}px)`,
    });
  }
  return frames;
}
