"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  type Bit,
  type Details,
  plusBits,
  replyLine,
  summaryLines,
} from "./summary";
import flow from "./flow.module.css";
import styles from "./summary-step.module.css";

/**
 * Step 7, “Your cake.” (1893:14707, note 1893:14777): the whole enquiry as one sentence, every answer violet and
 * underlined; tapping one goes back to its step, which opens with the answers given and comes straight back here
 * (Proposal 11.B8a). Anything still open shows as ??? and can be tapped too, or sent as it is. Under “Send it to
 * Linda”, where the reply will go; on the left a tilted note: it is only a rough description.
 *
 * Slice B8a: the page and its taps. The send itself (the enquiry saved, e-mail 6, the admin) is slice B8b.
 */
export function SummaryStep({
  details,
  town,
  onChange,
}: {
  details: Details;
  /** Settings → the town, for “collected in Winchburgh”. */
  town: string;
  /** Back to step `step` to change an answer; `from` is the tapped answer (its press plays to the end). */
  onChange: (step: number, from: HTMLElement) => void;
}) {
  const [notYet, setNotYet] = useState(false);
  const lines = summaryLines(details, town);
  const plus = plusBits(details);
  const reply = replyLine(details.about);

  const bit = (b: Bit, i: number) => (
    <button
      key={b.key}
      type="button"
      className={styles.answer}
      data-answer={b.key}
      data-open={b.words ? undefined : ""}
      onClick={(e) => onChange(b.step, e.currentTarget)}
      data-pressable
    >
      {b.words ?? (
        <>
          <span aria-hidden>
            {[0, 1, 2].map((k) => (
              <span
                key={k}
                className={styles.mark}
                style={{ "--i": i * 3 + k } as React.CSSProperties}
              >
                ?
              </span>
            ))}
          </span>
          <span className="visually-hidden">not answered yet</span>
        </>
      )}
      <span className="visually-hidden">
        {b.words ? " — change it" : " — fill it in"}
      </span>
    </button>
  );

  let n = 0;
  return (
    <div className={styles.step}>
      <h1
        id="bx-step-title"
        className={`${flow.stepTitle} ${styles.title}`}
        tabIndex={-1}
        data-out
        data-pop
      >
        <span>Your</span> <em>cake.</em>
      </h1>
      <p className={styles.sub} data-out data-pop>
        have a look — tap anything to change it
      </p>
      <p className={styles.sentence} data-out data-pop>
        {lines.map((line, l) => (
          <span key={l} className={styles.line}>
            {line.map((p, k) =>
              typeof p === "string" ? <span key={k}>{p}</span> : bit(p, n++),
            )}
          </span>
        ))}
      </p>
      {plus.length > 0 && (
        <p className={styles.plus} data-out data-pop>
          plus{" "}
          {plus.map((b, k) => (
            <span key={b.key}>
              {k > 0 && (k === plus.length - 1 ? " and " : ", ")}
              {bit(b, n++)}
            </span>
          ))}
        </p>
      )}
      <div className={styles.note} data-out data-pop>
        <p className={styles.card}>
          All of this is only a rough description, i will help you throuh the
          rest
        </p>
        <span className={styles.badge} aria-hidden>
          <span>!</span>
        </span>
      </div>
      <div className={styles.send} data-out data-pop>
        <Button onClick={() => setNotYet(true)}>Send it to Linda</Button>
      </div>
      <p className={styles.reply} data-out data-pop>
        {notYet ? (
          <span className={styles.notYet} role="status">
            Not sent yet: sending is still being built (slice B8b) — nothing has
            left this page.
          </span>
        ) : reply ? (
          <>
            {reply.before}
            <button
              type="button"
              className={styles.to}
              onClick={(e) => onChange(6, e.currentTarget)}
            >
              {reply.to}
              <span className="visually-hidden"> — change it</span>
            </button>
            {reply.after}
          </>
        ) : null}
      </p>
    </div>
  );
}
