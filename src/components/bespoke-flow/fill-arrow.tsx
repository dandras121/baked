"use client";

import { useLayoutEffect, useRef } from "react";
import { isMotionReduced } from "@/motion/reduced-motion";

/** The arrow's line, from its end by the words to its head (Figma 1868:14844 “Line 35”, its middle line, 1 wide). */
const SHAFT =
  "M388.844 0.432L368.987 11.958C316.05 42.683 255.839 58.635 194.633 58.148C129.754 57.631 66.067 75.586 11.011 109.915L0.499 116.469";
/** The head as drawn, its tip at the line's end. */
const HEAD = "M4.883 117.486L0.499 116.469L1.516 112.086";
const TIP = { x: 0.499, y: 116.469 };
const WIDTH = 390;

/** As the window's slide in when-step.module.css (.arrowClip): the head keeps to its edge. */
const DRAW = {
  ms: 720,
  delay: 180,
  easing: "cubic-bezier(0.45, 0, 0.3, 1)",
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
    const frames = headFrames(line);
    run.current = g.animate(shown ? frames : [...frames].reverse(), {
      duration: DRAW.ms,
      delay: DRAW.delay,
      easing: DRAW.easing,
      fill: "both",
    });
  }, [shown]);

  useLayoutEffect(() => () => run.current?.cancel(), []);

  return (
    <>
      <span className={clipClass} aria-hidden data-out>
        <svg
          className={arrowClass}
          viewBox={`0 0 ${WIDTH} 118`}
          fill="none"
          focusable="false"
        >
          <path ref={shaft} d={SHAFT} stroke="currentColor" />
        </svg>
      </span>
      <span className={headClass} aria-hidden data-out>
        <svg
          viewBox={`0 0 ${WIDTH} 118`}
          fill="none"
          overflow="visible"
          focusable="false"
        >
          <g ref={head} style={{ opacity: 0 }}>
            <path
              d={HEAD}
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
function headFrames(line: SVGPathElement): Keyframe[] {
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
    const l = lengthAt(WIDTH * (1 - k / SAMPLES));
    const p = at(l);
    const turn = heading(l) - end;
    frames.push({
      offset: k / SAMPLES,
      opacity: k === 0 ? 0 : 1,
      transform: `translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px) rotate(${turn.toFixed(2)}deg) translate(${-TIP.x}px, ${-TIP.y}px)`,
    });
  }
  return frames;
}
