"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  avoidWords,
  EMPTY_TASTE,
  flavourWords,
  nextTasteBlank,
  NOTES_MAX,
  type Taste,
  type TasteBlank,
} from "./taste-answers";
import { TastePopup } from "./taste-popups";
import flow from "./flow.module.css";
import styles from "./taste-step.module.css";

/** The widest a sentence may be (px at 1280), so a long answer stays clear of the note on the left. */
const LINE_MAX = 670;

/** What a screen reader hears for a blank without an answer. */
const SPOKEN: Record<TasteBlank, string> = {
  sponge: "what kind of",
  filling: "what",
  avoid: "what",
};

/**
 * Step 4, “The taste.” (1890:14538, note 1890:14716). Three sentences, each a button like step 2's: “A ??? sponge”,
 * “with ??? filling,”, “and ??? to avoid.”; pressing one opens its popup, and “Done” writes the answer into the
 * sentence, violet and underlined. “Not sure yet” keeps the question marks (still an answer). On the left, a note
 * for Linda. “Continue” opens the first sentence still without an answer, round and round (answer 4A), then goes on.
 */
export function TasteStep({
  kitchen,
  onDone,
}: {
  /** Settings → the kitchen also handles, as words. */
  kitchen: string[];
  onDone: (taste: Taste) => void;
}) {
  const [t, setT] = useState<Taste>(EMPTY_TASTE);
  const [open, setOpen] = useState<TasteBlank | null>(null);
  const lines = {
    sponge: useRef<HTMLButtonElement>(null),
    filling: useRef<HTMLButtonElement>(null),
    avoid: useRef<HTMLButtonElement>(null),
  };
  const last = useRef<TasteBlank>("sponge");
  const notes = useRef<HTMLDivElement>(null);
  // A sentence wider than LINE_MAX (a long answer) is set smaller till it fits; set once per answer, not animated.
  useLayoutEffect(() => {
    for (const el of Object.values(lines).map((r) => r.current)) {
      if (!el) continue;
      el.style.removeProperty("--fit");
      // One design pixel, from the note (244 wide as drawn).
      const u = (notes.current?.offsetWidth ?? 244) / 244;
      // Fraunces draws smaller type a little wider (its optical size), so the fit is found in a few steps.
      let fit = 1;
      for (let i = 0; i < 4 && el.offsetWidth > LINE_MAX * u + 0.5; i++) {
        fit *= (LINE_MAX * u) / el.offsetWidth;
        el.style.setProperty("--fit", fit.toFixed(3));
      }
    }
  });
  const fill = (b: TasteBlank) => {
    last.current = b;
    setOpen(b);
  };
  const next = () => {
    const b = nextTasteBlank(t);
    if (b) fill(b);
    else onDone({ ...t, notes: t.notes.trim() });
  };

  const sponge = t.sponge && flavourWords(t.sponge);
  const line = (b: TasteBlank, children: React.ReactNode) => (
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
      <span className="visually-hidden">
        {(b === "avoid" ? t.avoid.length : t[b])
          ? " Change it."
          : " Fill it in."}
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
        <span>The</span> <em>taste.</em>
      </h1>
      <p className={styles.sub} data-out data-pop>
        pick what you love, or leave it to Linda
      </p>
      {line(
        "sponge",
        <>
          {/* “Linda’s choice of sponge” takes no “A”. */}
          {sponge?.startsWith("Linda") ? "" : "A "}
          <Slot
            blank="sponge"
            first={0}
            answer={t.sponge}
            words={sponge}
          />{" "}
          sponge
        </>,
      )}
      {line(
        "filling",
        <>
          with{" "}
          <Slot
            blank="filling"
            first={3}
            answer={t.filling}
            words={t.filling && flavourWords(t.filling)}
          />{" "}
          filling,
        </>,
      )}
      {line(
        "avoid",
        <>
          and{" "}
          <Slot
            blank="avoid"
            first={6}
            answer={t.avoid.length ? "yes" : null}
            words={t.avoid.length ? avoidWords(t.avoid) : null}
          />{" "}
          to avoid.
        </>,
      )}
      <div ref={notes} className={styles.notes} data-writable data-out data-pop>
        <textarea
          className={styles.text}
          aria-label="Notes for Linda"
          placeholder="Some notes I want to leave here..."
          maxLength={NOTES_MAX}
          value={t.notes}
          onChange={(e) => setT((x) => ({ ...x, notes: e.target.value }))}
        />
      </div>
      <span className={styles.badge} aria-hidden data-out data-pop>
        <span>!</span>
      </span>
      <div className={styles.next} data-out data-pop>
        <Button onClick={next}>Continue</Button>
      </div>
      <TastePopup
        blank={open}
        taste={t}
        kitchen={kitchen}
        returnFocus={() => lines[last.current].current}
        onClose={() => setOpen(null)}
        onAnswer={(a) => {
          setT((x) => ({ ...x, ...a }));
          setOpen(null);
        }}
      />
    </div>
  );
}

/**
 * A blank: the light rule with three waving question marks over it; once answered, the answer's words in its place,
 * violet and underlined (they pop in). “Not sure yet” is an answer without words: the marks stay, still.
 */
function Slot({
  blank,
  first,
  answer,
  words,
}: {
  blank: TasteBlank;
  first: number;
  answer: string | null;
  words: string | null;
}) {
  if (answer && words)
    return (
      <span className={styles.answer} data-answer={blank}>
        {words}
      </span>
    );
  return (
    <>
      <span className="visually-hidden">
        {answer ? "not sure yet" : SPOKEN[blank]}
      </span>
      <span
        className={styles.blank}
        aria-hidden
        data-answer={answer ? blank : undefined}
      >
        ______
        <span className={styles.marks}>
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
