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
    // The parts' pop-in is running (flow-motion popIn): the mascot waits for it, then rises from under the edge, a
    // little past its place and back, and wiggles once.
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
        { transform: "translateY(-6%) rotate(-3deg)", offset: 0.5 },
        { transform: "translateY(2%) rotate(2deg)", offset: 0.72 },
        { transform: "translateY(-1%) rotate(-1deg)", offset: 0.88 },
        { transform: "none" },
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
