"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { isMotionReduced } from "@/motion/reduced-motion";
import { COVERED_AT, SLIDE_MS, slideKeyframes } from "./flow-motion";
import { Intro } from "./intro";
import { Stepper } from "./stepper";
import { type FlowStep, INTRO } from "./steps";
import styles from "./flow.module.css";

/**
 * The new bespoke enquiry, desktop (Bohoka 2026-12-16). One page: “Let's get started”, then the steps, each with the
 * indicator on top. “Start enquiry” slides the first step in from the right over the intro, as a page opens; from
 * there on the steps change in place (later slices). Built at /bespoke/new till it can send (slice B8).
 */
export function BespokeFlow() {
  const [step, setStep] = useState<FlowStep>(INTRO);
  /** The step being covered by the one sliding in. */
  const [old, setOld] = useState<FlowStep | null>(null);
  const [answers] = useState<(string | null)[]>([]);
  const now = useRef<HTMLDivElement>(null);
  const behind = useRef<HTMLDivElement>(null);
  /** The step whose heading last took the focus (the page's first showing keeps the focus where it is). */
  const focused = useRef<FlowStep>(INTRO);

  const go = (to: FlowStep) => {
    if (to === step) return;
    setOld(isMotionReduced() ? null : step);
    setStep(to);
  };

  useLayoutEffect(() => {
    const el = now.current;
    if (!el) return;
    // The new step's heading takes the focus (it is read out), without scrolling.
    if (focused.current !== step) {
      focused.current = step;
      el.querySelector<HTMLElement>("h1, h2")?.focus({ preventScroll: true });
    }
    if (old === null) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    const slide = el.animate(slideKeyframes(el.offsetWidth), {
      duration: SLIDE_MS,
    });
    const gone = behind.current?.animate(
      [{ opacity: 1 }, { opacity: 1, offset: COVERED_AT }, { opacity: 0 }],
      { duration: SLIDE_MS, easing: "steps(1, end)", fill: "forwards" },
    );
    let over = false;
    const end = () => {
      if (over) return;
      over = true;
      setOld(null);
    };
    slide.finished.then(end, () => {});
    return () => {
      over = true;
      slide.cancel();
      gone?.cancel();
    };
  }, [step, old]);

  const view = (s: FlowStep): ReactNode =>
    s === INTRO ? (
      <Intro onStart={() => go(1)} />
    ) : (
      <StepPage step={s} answers={answers} />
    );

  // Each step keeps its key, so the one going behind stays as it is (its pictures do not pop again).
  const shown = old === null ? [step] : [old, step];
  return (
    <div className={styles.flow} data-step={step}>
      {shown.map((s) => (
        <div
          key={s}
          ref={s === step ? now : behind}
          className={s === step ? styles.now : styles.behind}
          inert={s !== step}
          aria-hidden={s !== step || undefined}
        >
          {view(s)}
        </div>
      ))}
    </div>
  );
}

/** A step: the indicator, then its title (the rest comes slice by slice, BUILD order B2–B8). */
function StepPage({
  step,
  answers,
}: {
  step: FlowStep;
  answers: (string | null)[];
}) {
  return (
    <section className={styles.step} aria-labelledby="bx-step-title">
      <Stepper step={step} answers={answers} />
      <h1 id="bx-step-title" className={styles.stepTitle} tabIndex={-1}>
        <span>The</span> <span>occasion.</span>
      </h1>
    </section>
  );
}
