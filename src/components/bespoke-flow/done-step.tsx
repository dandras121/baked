"use client";

import { useEffect, useRef } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { isMotionReduced } from "@/motion/reduced-motion";
import flow from "./flow.module.css";
import styles from "./done-step.module.css";

/** The mascot peeks in this long after the last part has come in (ms). */
export const PEEK_AFTER_MS = 250;
export const PEEK_MS = 900;

/**
 * Done (Figma 1894:14738 “Bespoke · Elküldve — Done!”), once the enquiry has gone to Linda (Bohoka 2026-12-17): “Thank
 * you!”, “for trusting me with your dream cake”, the note and when the reply comes pop in one after another (the
 * steps' own pop, flow-motion popIn), then the mascot peeks in from the bottom edge. Top left “Back to home”, top
 * right “Summary”: what was sent, as a page (Bohoka: „a jobb felsőbe pedig egy summary gombot”). Reduced motion: all
 * at once.
 */
export function DoneStep({ onSummary }: { onSummary: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const mascot = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = root.current;
    const m = mascot.current;
    if (!el || !m || isMotionReduced()) return;
    // The parts' pop-in is running (flow-motion popIn): the mascot waits for it, then rises from under the edge to its
    // place, dips a little and sways once. It never goes higher than its place and never tilts (Bohoka 2026-12-17:
    // the plate under the cake is never seen, not even mid-way).
    const popping = el
      .getAnimations({ subtree: true })
      .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity);
    const end = Math.max(
      0,
      ...popping.map((a) => {
        const t = a.effect?.getComputedTiming();
        return Number(t?.endTime ?? 0) - Number(a.currentTime ?? 0);
      }),
    );
    const peek = m.animate(
      [
        {
          transform: "translateY(100%)",
          easing: "cubic-bezier(0.2, 0.9, 0.3, 1)",
        },
        { transform: "translate(0, 0)", offset: 0.45, easing: "ease-in-out" },
        {
          transform: "translate(-1.5%, 3%)",
          offset: 0.62,
          easing: "ease-in-out",
        },
        {
          transform: "translate(1.5%, 0)",
          offset: 0.78,
          easing: "ease-in-out",
        },
        {
          transform: "translate(-0.5%, 1%)",
          offset: 0.9,
          easing: "ease-in-out",
        },
        { transform: "translate(0, 0)" },
      ],
      {
        duration: PEEK_MS,
        delay: end + PEEK_AFTER_MS,
        fill: "backwards",
      },
    );
    return () => peek.cancel();
  }, []);

  return (
    <div ref={root} className={styles.step}>
      <h1
        id="bx-step-title"
        className={`${flow.stepTitle} ${styles.title}`}
        tabIndex={-1}
        data-pop
      >
        <span>Thank</span> <em>you!</em>
      </h1>
      <p className={styles.sub} data-pop>
        for trusting me with your dream cake
      </p>
      <div className={styles.note} data-pop>
        <p className={styles.card}>
          everything has arrived and the designin has started
        </p>
        <span className={styles.badge} aria-hidden>
          note!
        </span>
      </div>
      <p className={styles.reply} data-pop>
        I will reach back to you as soon as possible
      </p>
      {/* Last in the page, so they pop in after the words; drawn at the top corners. */}
      <div className={styles.top}>
        <span data-pop>
          <ButtonLink href="/" variant="outline" size="compact">
            Back to home
          </ButtonLink>
        </span>
        <span data-pop>
          <Button variant="outline" size="compact" onClick={onSummary}>
            Summary
          </Button>
        </span>
      </div>
      <span ref={mascot} className={styles.mascot} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-mark.svg" alt="" />
      </span>
    </div>
  );
}
