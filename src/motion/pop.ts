/**
 * The pop-up motion (Bohoka 2026-12-16: „minden ilyen kis felugró ablaknak legyen egy ilyen pop-up animációja …
 * felugrik … laza, fluid”). Replaces the calm ANIM-12 / ANIM-13 / ANIM-15 ways in (DEVIATIONS 10.D1): a dialog
 * pops from a little smaller and lower, overshoots a touch and settles; the bottom sheet slides up a few pixels past
 * its place and settles back; the cookie bar pops up from its bottom edge. Transform and opacity only, every motion
 * under 1 s, reduced motion = instant (the callers skip it).
 */

/** Fast start, soft landing: the first, big part of a spring. */
const SPRING_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
/** The small swing back and forth at the end. */
const SETTLE = "cubic-bezier(0.45, 0, 0.55, 1)";

export const POP = {
  /** Centred dialog: 0.86 → 1.025 → 0.993 → 1, from 16 px lower. */
  dialog: {
    ms: 480,
    fadeMs: 180,
    keyframes: [
      {
        offset: 0,
        transform: "translateY(16px) scale(0.86)",
        easing: SPRING_OUT,
      },
      {
        offset: 0.45,
        transform: "translateY(-3px) scale(1.025)",
        easing: SETTLE,
      },
      {
        offset: 0.72,
        transform: "translateY(1px) scale(0.993)",
        easing: SETTLE,
      },
      { offset: 1, transform: "none" },
    ] as Keyframe[],
  },
  /** Bottom sheet: up from below the screen, 6 px past its place, back. `from` is the drop below the screen. */
  sheet: {
    ms: 520,
    overshootPx: 6,
    keyframes: (from: string): Keyframe[] => [
      { offset: 0, transform: from, easing: SPRING_OUT },
      { offset: 0.6, transform: "translateY(-6px)", easing: SETTLE },
      { offset: 1, transform: "none" },
    ],
  },
  /** Cookie bar: pops up from its bottom edge, 0.9 → 1.02 → 0.996 → 1, from 28 px lower. */
  bar: {
    ms: 520,
    keyframes: [
      {
        offset: 0,
        opacity: 0,
        transform: "translateY(28px) scale(0.9)",
        easing: SPRING_OUT,
      },
      {
        offset: 0.5,
        opacity: 1,
        transform: "translateY(-4px) scale(1.02)",
        easing: SETTLE,
      },
      {
        offset: 0.78,
        transform: "translateY(1px) scale(0.996)",
        easing: SETTLE,
      },
      { offset: 1, opacity: 1, transform: "none" },
    ] as Keyframe[],
  },
  /** The veil behind a dialog or sheet fades in. */
  scrimMs: 300,
} as const;
