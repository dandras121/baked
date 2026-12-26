"use client";

import { useEffect, useRef, useState } from "react";
import { useDraft } from "./saved";
import { NextButton } from "./next-button";
import type { CalendarDate } from "@/lib/london-time";
import { isMotionReduced } from "@/motion/reduced-motion";
import { Marks } from "./marks";
import { FillArrow } from "./fill-arrow";
import {
  type Blank,
  nextBlank,
  sentenceDate,
  type WhenAnswers,
} from "./when-answers";
import { DatePopup, PeoplePopup } from "./when-popups";
import flow from "./flow.module.css";
import styles from "./when-step.module.css";

/** “click it to fill it in!” waits this long after the step's parts have popped up (Bohoka 2026-12-16: 1 s). */
export const HINT_AFTER_MS = 1000;

/** Where each blank's question marks start, from its left end (Figma 1868:14476, px at 1280). */
const MARKS_AT: Record<Blank, number> = { people: 7, date: 69 };

/** The pause between “That’s my answer” closing its popup and “When?” opening (its way out, ANIM-12, and a breath). */
const NEXT_POPUP_MS = 220;

/**
 * Step 2, “For when and for how many?” (1868:14476). The sentence “For ??? people on ???.” is one button: it grows
 * as every button does (ANIM-07) and its question marks wave, each growing 13 % in reading order, over and over. A
 * second after the step has popped up, “click it to fill it in!” appears, its arrow draws itself to the sentence and
 * the words wobble now and then, like a warning. Transform and opacity only; reduced motion = all at once, still.
 *
 * Pressing the sentence opens “For how many?”, and its answer “When?” (B3b); each answer pops into its blank. “let’s
 * talk about your idea” opens the first blank still without an answer, round and round (answer 4A), then goes on.
 */
export function WhenStep({
  occasion,
  leadWeeks,
  start,
  onDone,
  onDraft,
}: {
  occasion: string;
  leadWeeks: number;
  /** The answer given before (back from the summary): the step opens with it. */
  start?: WhenAnswers;
  onDone: (a: { people: number; date: CalendarDate }) => void;
  /** What the step holds as it changes (kept over a refresh: saved.ts). */
  onDraft?: (value: WhenAnswers) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const sentence = useRef<HTMLButtonElement>(null);
  const [hint, setHint] = useState(false);
  const [a, setA] = useState<WhenAnswers>(
    start ?? { people: null, date: null },
  );
  useDraft(a, onDraft);
  const [open, setOpen] = useState<Blank | null>(null);
  /** The hint stays till both blanks are answered (Bohoka 2026-12-26: „amikor az utolsó kitöltést is leokéztuk”). */
  const answered = a.people !== null && a.date !== null;
  const later = useRef(0);
  useEffect(() => () => clearTimeout(later.current), []);

  const fill = (b: Blank) => {
    setOpen(b);
  };
  /** Pressed too early: once the button has shaken, the first blank still missing opens (answer 4A). */
  const wait = () => {
    const b = nextBlank(a);
    if (b) fill(b);
  };
  const back = () => sentence.current;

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
    <div
      ref={root}
      className={styles.step}
      data-hint={(hint && !answered) || undefined}
    >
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
        you can give an approximate date if you’re not sure of something
      </p>
      <div className={styles.row}>
        <button
          ref={sentence}
          type="button"
          className={styles.sentence}
          onClick={() => fill(nextBlank(a) ?? "people")}
          data-pressable
          data-out
          data-pop
        >
          {/* Read out as “For how many people on which day. Fill it in.” (SPOKEN) */}
          For{" "}
          <BlankSlot
            blank="people"
            first={0}
            answer={a.people ? String(a.people) : null}
          />{" "}
          {a.people === 1 ? "person" : "people"}
          {/* (the upright tablet sets “on …” on a line of its own) */}
          <br className={styles.turn} /> on{" "}
          <BlankSlot
            blank="date"
            first={3}
            answer={a.date ? sentenceDate(a.date) : null}
          />
          <span aria-hidden>.</span>
          <span className="visually-hidden">
            {nextBlank(a) ? ". Fill it in." : ". Change it."}
          </span>
        </button>
      </div>
      <div className={styles.next} data-out data-pop>
        <NextButton
          ready={!nextBlank(a)}
          onGo={() => onDone({ people: a.people!, date: a.date! })}
          onWait={wait}
        >
          let’s talk about your idea
        </NextButton>
      </div>
      <span className={styles.hint} aria-hidden data-out>
        <span className={styles.hintWords}>
          <span className={styles.click}>click</span>
          <span className={styles.tap}>tap</span> it to fill it in!
        </span>
      </span>
      <FillArrow
        shown={hint && !answered}
        clipClass={styles.arrowClip}
        arrowClass={styles.arrow}
        headClass={styles.arrowHead}
      />
      <PeoplePopup
        open={open === "people"}
        start={a.people}
        returnFocus={back}
        onClose={() => setOpen(null)}
        onAnswer={(people) => {
          setA((x) => ({ ...x, people }));
          setOpen(null);
          if (a.date) return;
          later.current = window.setTimeout(
            () => setOpen("date"),
            isMotionReduced() ? 0 : NEXT_POPUP_MS,
          );
        }}
      />
      <DatePopup
        open={open === "date"}
        start={a.date}
        occasion={occasion}
        leadWeeks={leadWeeks}
        returnFocus={back}
        onClose={() => setOpen(null)}
        onAnswer={(date) => {
          setA((x) => ({ ...x, date }));
          setOpen(null);
        }}
      />
    </div>
  );
}

/** What a screen reader hears for a blank without an answer. */
const SPOKEN: Record<Blank, string> = { people: "how many", date: "which day" };

/**
 * A blank: the light rule of underscores, with three waving question marks over it; once answered, the answer in
 * its place (it pops in).
 */
function BlankSlot({
  blank,
  first,
  answer,
}: {
  blank: Blank;
  first: number;
  answer: string | null;
}) {
  if (answer)
    return (
      <span className={styles.answer} data-answer={blank}>
        {answer}
      </span>
    );
  return (
    <>
      <span className="visually-hidden">{SPOKEN[blank]}</span>
      <span className={styles.blank} aria-hidden>
        {blank === "people" ? "____" : "________"}
        <Marks
          first={first}
          className={styles.marks}
          style={{ "--at": MARKS_AT[blank] } as React.CSSProperties}
        />
      </span>
    </>
  );
}
