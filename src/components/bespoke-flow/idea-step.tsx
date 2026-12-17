"use client";

import { useMemo, useRef, useState } from "react";
import { useDraft } from "./saved";
import { useLift } from "./lift";
import liftStyles from "./lift.module.css";
import {
  PictureTiles,
  type PicturesState,
} from "@/components/uploads/picture-tiles";
import { NextButton } from "./next-button";
import type { BlobMode } from "@/lib/storage";
import { PICTURE_COPY } from "@/lib/uploads/rules";
import { countCharacters } from "@/lib/words";
import { IDEA_MAX } from "./idea-answer";
import { Rolling } from "./rolling";
import type { Picture } from "./summary";
import flow from "./flow.module.css";
import styles from "./idea-step.module.css";

/** The character count from which the box says how many are left. */
const COUNT_FROM = IDEA_MAX - 80;

export type Idea = { text: string; pictures: Picture[] };

/**
 * Step 3, “The cake as you imagined it.” (1868:14613): the idea in the customer's own words, and up to three
 * reference pictures in three scattered white cards (PictureTiles, the old form's uploads: each picture uploads as
 * soon as it is picked). Its parts pop in one after another, the cards left to right. “move to the next step” goes
 * on once there are words or a picture; with pictures still uploading it waits for them, then goes on by itself.
 * The button turns to go on (ring, tick, words) once the words are given: Enter in the box (Shift+Enter is a new
 * line), or leaving the box — not at the first letter (Bohoka 2026-12-17). Pressed with words in the box but not yet
 * given, it simply goes on.
 */
export function IdeaStep({
  formKey,
  direct,
  start,
  onDone,
  onDraft,
}: {
  formKey: () => string;
  direct: BlobMode;
  /** The answer given before (back from the summary): the words and pictures are there again. */
  start?: Idea;
  onDone: (idea: Idea) => void;
  /** What the step holds as it changes (kept over a refresh: saved.ts). */
  onDraft?: (idea: Idea) => void;
}) {
  const [text, setText] = useState(start?.text ?? "");
  /** The words are given (Enter, or the box left): the button may turn. Back from the summary they are. */
  const [given, setGiven] = useState(!!start?.text.trim());
  const [pictures, setPictures] = useState<PicturesState>({
    ids: start?.pictures.map((p) => p.id) ?? [],
    pending: 0,
    shown: start?.pictures ?? [],
  });
  const [problem, setProblem] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const card = useRef<HTMLDivElement>(null);
  /** The box is lifted to the middle before it is written in (lift.ts). */
  const { lifted, lift, drop } = useLift(card, box);
  const used = countCharacters(text);
  const shown = pictures.shown;
  useDraft(
    useMemo(() => ({ text, pictures: shown ?? [] }), [text, shown]),
    onDraft,
  );

  const ready =
    (given && !!text.trim()) || pictures.ids.length > 0 || pictures.pending > 0;
  /** Pressed before the words were given: with words in the box, that gives them and goes on (no shake). */
  const early = () => {
    if (!text.trim()) return false;
    setGiven(true);
    go(pictures);
    return true;
  };
  /** Pressed too early: once the button has shaken, the reason under the box and the box takes the focus. */
  const wait = () => {
    setProblem(
      "Not moved on yet: write a few words about the cake, or add a picture.",
    );
    box.current?.focus();
  };
  const go = (now: PicturesState) => {
    if (!text.trim() && !now.ids.length && !now.pending) return wait();
    if (now.pending) {
      setWaiting(true);
      return;
    }
    setWaiting(false);
    onDone({ text: text.trim(), pictures: now.shown ?? [] });
  };

  return (
    <div className={styles.step}>
      <h1
        id="bx-step-title"
        className={`${flow.stepTitle} ${styles.title}`}
        tabIndex={-1}
        data-out
        data-pop
      >
        <span>The cake as you</span> <em>imagined it.</em>
      </h1>
      <div
        ref={card}
        className={`${styles.idea} ${liftStyles.box}`}
        data-writable
        data-out
        data-pop
      >
        <textarea
          ref={box}
          className={styles.text}
          aria-label="Your idea"
          aria-describedby="bx-idea-problem"
          placeholder="Write your thoughts into sentences..."
          maxLength={IDEA_MAX}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setProblem(null);
            if (!e.target.value.trim()) setGiven(false);
          }}
          onKeyDown={(e) => {
            // Enter gives the words (the keyboard closes on a tablet); Shift+Enter is a new line.
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing)
              return;
            e.preventDefault();
            if (!text.trim()) return;
            setGiven(true);
            e.currentTarget.blur();
          }}
          onFocus={() => !lifted && lift(true)}
          onBlur={() => {
            if (text.trim()) setGiven(true);
            drop();
          }}
        />
        {!lifted && (
          <span
            className={liftStyles.cover}
            aria-hidden
            onClick={() => lift()}
          />
        )}
        {used >= COUNT_FROM && (
          <span className={styles.count} aria-live="polite">
            <Rolling value={String(IDEA_MAX - used)} /> left
          </span>
        )}
      </div>
      <div
        className={liftStyles.veil}
        data-shown={lifted || undefined}
        aria-hidden
        onClick={drop}
      />
      <p id="bx-idea-problem" className={styles.problem} role="alert">
        {problem}
      </p>
      <h2 className={styles.refs} data-out data-pop>
        <span>If you have pictures as</span> <em>references</em>
      </h2>
      <p className={styles.share} data-out data-pop>
        you can share them here
      </p>
      <div className={styles.tiles}>
        <PictureTiles
          look="scattered"
          restore={start?.pictures}
          purpose="enquiry"
          formKey={formKey}
          direct={direct}
          onChange={(next) => {
            setPictures(next);
            if (next.ids.length) setProblem(null);
            // The last upload finished: carry on with the move that was asked for.
            if (waiting && !next.pending) go(next);
          }}
        />
      </div>
      <div className={styles.next} data-out data-pop>
        <NextButton
          ready={ready}
          onGo={() => go(pictures)}
          onEarly={early}
          onWait={wait}
          busy={waiting}
          busyLabel={PICTURE_COPY.waiting(pictures.pending)}
        >
          move to the next step
        </NextButton>
      </div>
    </div>
  );
}
