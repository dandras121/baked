"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { isMotionReduced } from "@/motion/reduced-motion";
import { DONE, type FlowStep, STEP_NAMES, stepperItems } from "./steps";
import styles from "./flow.module.css";

/** The answer is written in letter by letter (ms apart; each letter 260 ms). */
const LETTER_MS = 32;

/**
 * Sent (Bohoka 2026-12-17): the steps' words and discs go, one after another, while the line closes over them into
 * one; it then opens in the middle and “Done!” pops up there (1894:14739). Timings (ms) from the send.
 */
export const MERGE = {
  /** each step's disc and words shrink and fade, this far apart */
  stagger: 30,
  fade: 260,
  /** the old row is gone by then: the line is one */
  joined: 520,
  /** the line opens in the middle */
  open: 560,
  openMs: 380,
  /** “Done!” pops up */
  done: 760,
} as const;

/**
 * The step indicator (1889:14538 “V2 · Bespoke progress”): a white bar, 64 design px from the sides; a step behind
 * shows the customer's answer by a violet tick, the current step dark and bold, the rest grey; the line between is
 * violet up to the current step, a hairline after it. When a step is answered (Bohoka 2026-12-16) its disc turns into
 * the tick with a pop, its answer is written in letter by letter, the line runs on to the next step and that disc
 * pops up dark — all within 0.9 s, transform and opacity only.
 */
export function Stepper({
  step,
  answers,
}: {
  step: FlowStep;
  answers: readonly (string | null | undefined)[];
}) {
  const items = stepperItems(step, answers);
  const done = step >= DONE;
  // The step just answered (its answer is drawn letter by letter, to be written in).
  const [seen, setSeen] = useState(step);
  const [fresh, setFresh] = useState<number | null>(null);
  // Just sent: the old row stays on top while its steps go (merging).
  const [merging, setMerging] = useState(false);
  if (seen !== step) {
    setSeen(step);
    setFresh(step === seen + 1 && step < DONE ? seen : null);
    if (step >= DONE && seen < DONE && !isMotionReduced()) setMerging(true);
  }
  const list = useRef<HTMLOListElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const row = bar.current;
    if (!merging || !row) return;
    const runs: Animation[] = [];
    const old = list.current;
    const parts = [
      ...(old?.querySelectorAll<HTMLElement>("[data-item]") ?? []),
    ];
    parts.forEach((p, i) =>
      runs.push(
        p.animate(
          [
            { opacity: 1, transform: "none" },
            { opacity: 0, transform: "scale(0.6)" },
          ],
          {
            duration: MERGE.fade,
            delay: i * MERGE.stagger,
            easing: "cubic-bezier(0.4, 0, 1, 1)",
            fill: "forwards",
          },
        ),
      ),
    );
    const at = (sel: string) => row.querySelector<HTMLElement>(sel);
    const line = at("[data-bar]");
    const gap = at("[data-gap]");
    const item = at("[data-item]");
    if (line)
      runs.push(
        line.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 240,
          delay: 160,
          fill: "backwards",
        }),
      );
    if (gap)
      runs.push(
        gap.animate([{ transform: "scaleX(0)" }, { transform: "none" }], {
          duration: MERGE.openMs,
          delay: MERGE.open,
          easing: "cubic-bezier(0.65, 0, 0.35, 1)",
          fill: "backwards",
        }),
      );
    if (item)
      runs.push(
        item.animate(
          [
            { transform: "scale(0.3)", opacity: 0 },
            { transform: "scale(1.15)", opacity: 1, offset: 0.6 },
            { transform: "none", opacity: 1 },
          ],
          {
            duration: 420,
            delay: MERGE.done,
            easing: "ease-out",
            fill: "backwards",
          },
        ),
      );
    const timer = window.setTimeout(() => setMerging(false), MERGE.joined);
    return () => {
      clearTimeout(timer);
      // (the row's own parts keep playing when only the old row goes)
      for (const r of runs)
        if (!row.contains((r.effect as KeyframeEffect | null)?.target ?? null))
          r.cancel();
    };
  }, [merging]);

  useLayoutEffect(() => {
    const ol = list.current;
    if (fresh === null || !ol || isMotionReduced()) return;
    const done = ol.querySelector<HTMLElement>(`li[data-n="${fresh}"]`);
    const now = ol.querySelector<HTMLElement>(`li[data-n="${fresh + 1}"]`);
    const runs: Animation[] = [];
    const disc = done?.querySelector<HTMLElement>("[data-disc]");
    if (disc)
      runs.push(
        disc.animate(
          [
            { transform: "scale(0.3)", opacity: 0 },
            { transform: "scale(1.25)", opacity: 1, offset: 0.55 },
            { transform: "none", opacity: 1 },
          ],
          { duration: 360, easing: "ease-out", fill: "backwards" },
        ),
      );
    // (on a phone the answer is written in on the line under the discs)
    const shown =
      ol.parentElement?.querySelector<HTMLElement>("[data-phone-fresh]");
    const letters = [
      ...((shown?.offsetParent ? shown : done)?.querySelectorAll<HTMLElement>(
        "[data-letter]",
      ) ?? []),
    ];
    letters.forEach((l, i) =>
      runs.push(
        l.animate(
          [
            { opacity: 0, transform: "translateY(5px) rotate(-10deg)" },
            { opacity: 1, transform: "none" },
          ],
          {
            duration: 260,
            delay: 80 + i * LETTER_MS,
            easing: "cubic-bezier(0.34, 1.5, 0.6, 1)",
            fill: "backwards",
          },
        ),
      ),
    );
    const written = 80 + letters.length * LETTER_MS;
    const line = now?.querySelector<HTMLElement>("[data-line]");
    if (line)
      runs.push(
        line.animate([{ transform: "scaleX(0)" }, { transform: "none" }], {
          duration: 280,
          delay: Math.min(written, 420),
          easing: "cubic-bezier(0.65, 0, 0.35, 1)",
          fill: "backwards",
        }),
      );
    const next = now?.querySelector<HTMLElement>("[data-item]");
    if (next)
      runs.push(
        next.animate(
          [
            { transform: "scale(0.7)", opacity: 0.4 },
            { transform: "scale(1.12)", opacity: 1, offset: 0.6 },
            { transform: "none", opacity: 1 },
          ],
          {
            duration: 300,
            delay: Math.min(written, 420) + 220,
            easing: "ease-out",
            fill: "backwards",
          },
        ),
      );
    return () => {
      for (const r of runs) r.cancel();
    };
  }, [fresh]);

  if (done)
    return (
      <nav
        className={`${styles.stepper} ${styles.sent}`}
        aria-label="Enquiry steps"
      >
        <div ref={bar} className={styles.doneRow}>
          <span className={styles.doneBar} data-bar aria-hidden />
          <span className={styles.doneMid}>
            <span className={styles.doneGap} data-gap aria-hidden />
            <span className={`${styles.item} ${styles.doneItem}`} data-item>
              <span className={styles.disc} aria-hidden>
                <Tick />
              </span>
              <span className="visually-hidden">All steps done: </span>
              Done!
            </span>
          </span>
        </div>
        {merging && (
          <ol ref={list} className={styles.merging} aria-hidden>
            {/* (the row as it was on the summary, which goes) */}
            {stepperItems(DONE - 1, answers).map((it) => (
              <li key={it.n} data-state={it.state}>
                {it.n > 1 && <span className={styles.line} />}
                <span className={styles.item} data-item>
                  <span className={styles.disc}>
                    {it.state === "done" ? <Tick /> : it.n}
                  </span>
                  <span className={styles.itemText}>{it.text}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </nav>
    );

  return (
    <nav className={styles.stepper} aria-label="Enquiry steps">
      <ol ref={list}>
        {items.map((it) => (
          <li
            key={it.n}
            data-n={it.n}
            data-state={it.state}
            aria-current={it.state === "now" ? "step" : undefined}
          >
            {it.n > 1 && <span className={styles.line} data-line aria-hidden />}
            <span className={styles.item} data-item>
              <span className={styles.disc} data-disc aria-hidden>
                {it.state === "done" ? <Tick /> : it.n}
              </span>
              <span className={styles.itemText}>
                <span className="visually-hidden">
                  Step {it.n}
                  {it.state === "done"
                    ? ", done: "
                    : it.state === "now"
                      ? ", now: "
                      : ": "}
                </span>
                {it.state === "done" && it.n === fresh ? (
                  <Letters text={it.text} />
                ) : (
                  it.text
                )}
              </span>
            </span>
          </li>
        ))}
      </ol>
      <PhoneInfo step={step} items={items} fresh={fresh} />
    </nav>
  );
}

/** The phone's names (1910:14986): step 5 is called as its title asks. */
const PHONE_NAMES = STEP_NAMES.map((n, i) =>
  i === 4 ? "Where & how much" : n,
);

/**
 * Under the phone's discs (1910:14986): “Step n of 7 · its name”, then the answers so far on one line, cut with “…”;
 * the one just given is written in letter by letter. Shown only on a phone; the steps' own words are read out.
 */
function PhoneInfo({
  step,
  items,
  fresh,
}: {
  step: FlowStep;
  items: ReturnType<typeof stepperItems>;
  fresh: number | null;
}) {
  const given = items.filter((it) => it.state === "done");
  return (
    <div className={styles.phoneInfo} aria-hidden>
      <p className={styles.phoneLabel}>
        <span>Step {step} of 7</span>
        <span>·</span>
        <strong>{PHONE_NAMES[step - 1]}</strong>
      </p>
      {given.length > 0 && (
        <p className={styles.phoneAnswers}>
          {given.map((it, i) => (
            <span key={it.n}>
              {i > 0 && " · "}
              {it.n === fresh ? (
                <span data-phone-fresh>
                  <Letters text={it.text} />
                </span>
              ) : (
                it.text
              )}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

/**
 * An answer as letters, to be written in one by one (read as the whole word). The letters of a word keep together,
 * so where the words wrap (the upright tablet's two lines) they break between words only.
 */
function Letters({ text }: { text: string }) {
  let n = 0;
  return (
    <>
      <span className="visually-hidden">{text}</span>
      <span aria-hidden>
        {text.split(" ").map((w, j) => (
          <span key={j}>
            {j > 0 && " "}
            <span className={styles.word}>
              {[...w].map((ch) => (
                <span key={n++} data-letter className={styles.letter}>
                  {ch}
                </span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </>
  );
}

/** The small tick in a done step's disc (10 × 10, stroke 1.6, as drawn). */
function Tick() {
  return (
    <svg viewBox="0 0 10 10" focusable="false">
      <path
        d="M2.2 5.2 4.1 7 7.8 3.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
