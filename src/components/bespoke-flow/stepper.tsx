"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { isMotionReduced } from "@/motion/reduced-motion";
import { type FlowStep, stepperItems } from "./steps";
import styles from "./flow.module.css";

/** The answer is written in letter by letter (ms apart; each letter 260 ms). */
const LETTER_MS = 32;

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
  // The step just answered (its answer is drawn letter by letter, to be written in).
  const [seen, setSeen] = useState(step);
  const [fresh, setFresh] = useState<number | null>(null);
  if (seen !== step) {
    setSeen(step);
    setFresh(step === seen + 1 ? seen : null);
  }
  const list = useRef<HTMLOListElement>(null);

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
    const letters = [
      ...(done?.querySelectorAll<HTMLElement>("[data-letter]") ?? []),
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
    </nav>
  );
}

/** An answer as letters, to be written in one by one (read as the whole word). */
function Letters({ text }: { text: string }) {
  return (
    <>
      <span className="visually-hidden">{text}</span>
      <span aria-hidden>
        {[...text].map((ch, i) => (
          <span key={i} data-letter className={styles.letter}>
            {ch === " " ? "\u00a0" : ch}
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
