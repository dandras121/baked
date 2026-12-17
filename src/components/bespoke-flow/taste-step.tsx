"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useDraft } from "./saved";
import { useLift } from "./lift";
import liftStyles from "./lift.module.css";
import { NextButton } from "./next-button";
import {
  avoidWords,
  EMPTY_TASTE,
  flavourWords,
  nextTasteBlank,
  NOTES_MAX,
  type Taste,
  type TasteBlank,
} from "./taste-answers";
import { Marks } from "./marks";
import { TastePopup } from "./taste-popups";
import { fitLine } from "./fit";
import { frameWidth } from "./frame";
import flow from "./flow.module.css";
import styles from "./taste-step.module.css";

/** The widest a sentence may be centred (px at 1280) and stay clear of the note on the left (its right edge 281, 24
 *  apart). A longer answer makes it grow sideways instead (Bohoka 2026-12-17: „oldalra növeld, ne csináld kisebbre”):
 *  it then starts at WIDE_LEFT and runs right, up to 40 from the edge; only past that is it set smaller. */
const CENTRED_MAX = 670;
const WIDE_LEFT = 305;
const LINE_MAX = 1280 - 40 - WIDE_LEFT;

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
  start,
  onDone,
  onDraft,
}: {
  /** The answer given before (back from the summary): the step opens with it. */
  start?: Taste;
  /** Settings → the kitchen also handles, as words. */
  kitchen: string[];
  onDone: (taste: Taste) => void;
  /** What the step holds as it changes (kept over a refresh: saved.ts). */
  onDraft?: (value: Taste) => void;
}) {
  const [t, setT] = useState<Taste>(start ?? EMPTY_TASTE);
  useDraft(t, onDraft);
  const [open, setOpen] = useState<TasteBlank | null>(null);
  // Once something is written in the note, its “!” has done its job and does not come back (Bohoka 2026-12-17).
  const [wrote, setWrote] = useState(!!start?.notes);
  const lines = {
    sponge: useRef<HTMLButtonElement>(null),
    filling: useRef<HTMLButtonElement>(null),
    avoid: useRef<HTMLButtonElement>(null),
  };
  const last = useRef<TasteBlank>("sponge");
  const notes = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  /** The note is lifted to the middle before it is written in (lift.ts). */
  const { lifted, lift, drop } = useLift(notes, field);
  // A sentence too wide to stay centred grows to the right; one wider than LINE_MAX is set smaller till it fits.
  useLayoutEffect(() => {
    // One design pixel, from the note (244 wide as drawn).
    const u = (notes.current?.offsetWidth ?? 244) / 244;
    // The upright tablet and the phone have the note under the sentences: they stay centred, 40 (the phone 20)
    // from either edge at most.
    const fw = frameWidth();
    const under = fw !== 1280;
    for (const r of Object.values(lines)) {
      const el = r.current;
      if (!el) continue;
      fitLine(el, fw === 834 ? 834 - 80 : fw === 402 ? 402 - 40 : LINE_MAX, u);
      el.toggleAttribute(
        "data-wide",
        !under && el.offsetWidth > CENTRED_MAX * u + 0.5,
      );
    }
  });
  const fill = (b: TasteBlank) => {
    last.current = b;
    setOpen(b);
  };
  /** Pressed too early: once the button has shaken, the first blank still missing opens (answer 4A). */
  const wait = () => {
    const b = nextTasteBlank(t);
    if (b) fill(b);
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
      <div
        ref={notes}
        className={`${styles.notes} ${liftStyles.box}`}
        data-writable
        data-out
        data-pop
      >
        <textarea
          ref={field}
          className={styles.text}
          aria-label="Notes for Linda"
          placeholder="Some notes I want to leave here..."
          maxLength={NOTES_MAX}
          value={t.notes}
          onChange={(e) => {
            const notes = e.target.value;
            if (notes.trim()) setWrote(true);
            setT((x) => ({ ...x, notes }));
          }}
          onFocus={() => !lifted && lift(true)}
          onBlur={drop}
        />
        {!lifted && (
          <span
            className={liftStyles.cover}
            aria-hidden
            onClick={() => lift()}
          />
        )}
        {/* Inside the note, so it grows with it (ANIM-05), then fades while the note is pointed at. */}
        {!wrote && (
          <span className={styles.badge} aria-hidden>
            <span>!</span>
          </span>
        )}
      </div>
      <div
        className={liftStyles.veil}
        data-shown={lifted || undefined}
        aria-hidden
        onClick={drop}
      />
      <div className={styles.next} data-out data-pop>
        <NextButton
          ready={!nextTasteBlank(t)}
          onGo={() => onDone({ ...t, notes: t.notes.trim() })}
          onWait={wait}
        >
          Continue
        </NextButton>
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
 * violet and underlined (they pop in). “Not sure yet” is an answer without words: the marks stay (and wave, as every
 * set does).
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
        <Marks first={first} className={styles.marks} />
      </span>
    </>
  );
}
