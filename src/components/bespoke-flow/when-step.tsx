"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { isMotionReduced } from "@/motion/reduced-motion";
import { FillArrow } from "./fill-arrow";
import flow from "./flow.module.css";
import styles from "./when-step.module.css";

/** “click it to fill it in!” waits this long after the step's parts have popped up (Bohoka 2026-12-16: 1 s). */
export const HINT_AFTER_MS = 1000;

/** Where each blank's question marks start, from its left end (Figma 1868:14476, px at 1280). */
const MARKS_AT = { people: 7, date: 69 } as const;
type Blank = keyof typeof MARKS_AT;

/**
 * Step 2, “For when and for how many?” (1868:14476). The sentence “For ??? people on ???.” is one button: it grows
 * as every button does (ANIM-07) and its question marks wave, each growing 5 % in reading order, over and over. A
 * second after the step has popped up, “click it to fill it in!” appears, its arrow draws itself to the sentence and
 * the words wobble now and then, like a warning. Transform and opacity only; reduced motion = all at once, still.
 */
export function WhenStep({
  onFill,
  onNext,
}: {
  onFill: () => void;
  onNext: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [hint, setHint] = useState(false);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    // The parts' pop-up (flow-motion popIn) is running by now: wait for its end, not for the endless wave. With
    // reduced motion nothing pops, and the hint is simply there.
    const reduced = isMotionReduced();
    const popping = el
      .getAnimations({ subtree: true })
      .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity);
    let timer = 0;
    let over = false;
    void Promise.all(popping.map((a) => a.finished.catch(() => {}))).then(
      () => {
        if (over) return;
        timer = window.setTimeout(
          () => setHint(true),
          reduced ? 0 : HINT_AFTER_MS,
        );
      },
    );
    return () => {
      over = true;
      clearTimeout(timer);
    };
  }, []);

  return (
    <div ref={root} className={styles.step} data-hint={hint || undefined}>
      <h1
        id="bx-step-title"
        className={flow.stepTitle}
        tabIndex={-1}
        data-out
        data-pop
      >
        <span>For</span> <em>when</em> <span>and for</span>{" "}
        <em>
          how many<span className={flow.qm}>?</span>
        </em>
      </h1>
      <p className={styles.sub} data-out data-pop>
        you can tell an aproximate data if you’re not sure in something
      </p>
      <div className={styles.row}>
        <button
          type="button"
          className={styles.sentence}
          onClick={onFill}
          data-pressable
          data-out
          data-pop
        >
          {/* Read out as “For how many people on which day. Fill it in.” (SPOKEN) */}
          For <BlankSlot blank="people" first={0} /> people on{" "}
          <BlankSlot blank="date" first={3} />
          <span aria-hidden>.</span>
        </button>
      </div>
      <div className={styles.next} data-out data-pop>
        <Button onClick={onNext}>let’s talk about your idea</Button>
      </div>
      <span className={styles.hint} aria-hidden data-out>
        <span className={styles.hintWords}>click it to fill it in!</span>
      </span>
      <span className={styles.arrowClip} aria-hidden data-out>
        <FillArrow className={styles.arrow} />
      </span>
    </div>
  );
}

/** What a screen reader hears for each blank. */
const SPOKEN: Record<Blank, string> = {
  people: "how many",
  // (the button ends with the blank as read out: a hidden full stop would be read apart)
  date: "which day. Fill it in.",
};

/** A blank: the light rule of underscores, with three waving question marks over it. */
function BlankSlot({ blank, first }: { blank: Blank; first: number }) {
  return (
    <>
      <span className="visually-hidden">{SPOKEN[blank]}</span>
      <span className={`${styles.blank} ${styles[blank]}`} aria-hidden>
        {blank === "people" ? "____" : "________"}
        <span
          className={styles.marks}
          style={{ "--at": MARKS_AT[blank] } as React.CSSProperties}
        >
          {[0, 1, 2].map((i) => (
            <span key={i} className={styles.mark}>
              <span style={{ "--i": first + i } as React.CSSProperties}>?</span>
            </span>
          ))}
        </span>
      </span>
    </>
  );
}
