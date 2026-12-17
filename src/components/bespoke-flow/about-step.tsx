"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useDraft } from "./saved";
import { NextButton } from "./next-button";
import {
  type About,
  type AboutBlank,
  EMPTY_ABOUT,
  nameProblem,
  nextAboutBlank,
  reachAt,
} from "./about-answers";
import { Marks } from "./marks";
import { ContactPopup, NamePopup } from "./about-popups";
import { fitLine } from "./fit";
import { frameWidth } from "./frame";
import flow from "./flow.module.css";
import styles from "./about-step.module.css";

/** The widest a sentence may be (px at 1280): a long e-mail is set smaller. */
const LINE_MAX = 1100;
/** On the upright tablet: 30 short of either edge. */
const LINE_MAX_TABLET = 834 - 60;
/** On the phone an answer is fitted, not the line (the line wraps): the column less the full stop. */
const ANSWER_MAX_PHONE = 362 - 14;
const SPOKEN: Record<AboutBlank, string> = {
  name: "your name",
  contact: "how to reach you",
};

/**
 * Step 6, “Nice to meet you.” (1893:14646, note 1893:14777): “Hi, I’m ???.” and “Reach me at ???.”, each a button
 * opening its popup; the name, and the e-mail (else the phone), are written in. Neither can be skipped: “summary”
 * shakes the first blank still missing, violet, and opens it (answer 4A), then goes on.
 */
export function AboutStep({
  start,
  onDone,
  onDraft,
}: {
  /** The answer given before (back from the summary): the step opens with it. */
  start?: About;
  onDone: (a: About) => void;
  /** What the step holds as it changes (kept over a refresh: saved.ts). */
  onDraft?: (value: About) => void;
}) {
  const [a, setA] = useState<About>(start ?? EMPTY_ABOUT);
  useDraft(a, onDraft);
  const [open, setOpen] = useState<AboutBlank | null>(null);
  const [shake, setShake] = useState<AboutBlank | null>(null);
  const lines = {
    name: useRef<HTMLButtonElement>(null),
    contact: useRef<HTMLButtonElement>(null),
  };
  const last = useRef<AboutBlank>("name");
  useLayoutEffect(() => {
    // One design pixel, from the step (1280 wide as drawn, at most; 834 on the upright tablet).
    const fw = frameWidth();
    const u =
      Math.min(lines.name.current?.parentElement?.offsetWidth ?? fw, fw) / fw;
    if (fw === 402) {
      for (const r of Object.values(lines)) {
        r.current?.style.removeProperty("--fit");
        fitLine(
          r.current?.querySelector<HTMLElement>(`.${styles.answer}`) ?? null,
          ANSWER_MAX_PHONE,
          u,
        );
      }
      return;
    }
    const max = fw === 834 ? LINE_MAX_TABLET : LINE_MAX;
    for (const r of Object.values(lines)) fitLine(r.current, max, u);
  });

  const fill = (b: AboutBlank) => {
    last.current = b;
    setOpen(b);
  };
  // Pressed too early: the button and the first blank still missing shake (note 1893:14777: „lilán megrázza”),
  // then its popup opens (answer 4A).
  const missing = nextAboutBlank(a);
  const shakeMissing = () => {
    if (!missing) return;
    last.current = missing;
    setShake(missing);
  };
  const wait = () => {
    setShake(null);
    if (missing) fill(missing);
  };
  const answer = (b: AboutBlank) =>
    b === "name" ? (nameProblem(a.name) ? null : a.name) : reachAt(a) || null;

  const slot = (b: AboutBlank, first: number) => {
    const words = answer(b);
    if (words)
      return (
        <span className={styles.answer} data-answer={b}>
          {words}
        </span>
      );
    return (
      <>
        <span className="visually-hidden">{SPOKEN[b]}</span>
        <span className={styles.blank} aria-hidden>
          {b === "name" ? "______" : "________"}
          <Marks
            first={first}
            className={styles.marks}
            data-shake={shake === b || undefined}
          />
        </span>
      </>
    );
  };
  const line = (b: AboutBlank, children: React.ReactNode) => (
    <button
      ref={lines[b]}
      type="button"
      className={`${styles.line} ${styles[b]}`}
      onClick={() => fill(b)}
      data-pressable
      data-out
      data-pop
    >
      {children}
      <span aria-hidden>.</span>
      <span className="visually-hidden">
        {answer(b) ? " Change it." : " Fill it in."}
      </span>
    </button>
  );

  return (
    <div className={styles.step}>
      <h1
        id="bx-step-title"
        className={`${flow.stepTitle} ${styles.title}`}
        tabIndex={-1}
        data-out
        data-pop
      >
        <span>Nice to</span> <em>meet you.</em>
      </h1>
      <p className={styles.sub} data-out data-pop>
        so Linda knows who to get back to
      </p>
      {line("name", <>Hi, I’m {slot("name", 0)}</>)}
      {line("contact", <>Reach me at {slot("contact", 3)}</>)}
      <div className={styles.next} data-out data-pop>
        <NextButton
          ready={!missing}
          onGo={() => onDone(a)}
          onShake={shakeMissing}
          onWait={wait}
        >
          summary
        </NextButton>
      </div>
      <NamePopup
        open={open === "name"}
        start={a.name}
        returnFocus={() => lines[last.current].current}
        onClose={() => setOpen(null)}
        onAnswer={(name) => {
          setA((x) => ({ ...x, name }));
          setOpen(null);
        }}
      />
      <ContactPopup
        open={open === "contact"}
        start={a}
        returnFocus={() => lines[last.current].current}
        onClose={() => setOpen(null)}
        onAnswer={(c) => {
          setA((x) => ({ ...x, ...c }));
          setOpen(null);
        }}
      />
    </div>
  );
}
