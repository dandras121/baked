"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  type Bit,
  type Details,
  plusBits,
  replyLine,
  summaryLines,
} from "./summary";
import { CONTACT } from "@/lib/contact";
import flow from "./flow.module.css";
import styles from "./summary-step.module.css";

/**
 * Step 7, “Your cake.” (1893:14707, note 1893:14777): the whole enquiry as one sentence, every answer violet and
 * underlined; tapping one goes back to its step, which opens with the answers given and comes straight back here
 * (Proposal 11.B8a). Anything still open shows as ??? and can be tapped too, or sent as it is. Under “Send it to
 * Linda”, where the reply will go; on the left a tilted note: it is only a rough description.
 *
 * “Send it to Linda” (slice B8b) sends it the old form's way (§7.1): saved, Linda's alert and e-mail 6, then
 * `/bespoke/sent`. While it goes the button turns busy (UI-03); if nothing was sent, the reason shows under it.
 */
export function SummaryStep({
  details,
  town,
  onChange,
  onSend,
}: {
  details: Details;
  /** Settings → the town, for “collected in Winchburgh”. */
  town: string;
  /** Back to step `step` to change an answer; `from` is the tapped answer (its press plays to the end). */
  onChange: (step: number, from: HTMLElement) => void;
  /** Sends it (with the hidden field's value); resolves with why nothing was sent, or goes on to the sent page. */
  onSend: (honeypot: string) => Promise<{ notice: string } | undefined>;
}) {
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, startSending] = useTransition();
  const honeypot = useRef<HTMLInputElement>(null);
  const send = () => {
    setNotice(null);
    startSending(async () => {
      const r = await onSend(honeypot.current?.value ?? "");
      if (r?.notice) setNotice(r.notice);
    });
  };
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
        <Button
          onClick={send}
          busy={sending}
          busyLabel="Sending"
          aria-describedby={notice ? "bx-send-notice" : undefined}
        >
          Send it to Linda
        </Button>
      </div>
      <div className={styles.honeypot} aria-hidden="true">
        <label htmlFor="bx-ref">Leave this empty</label>
        <input
          ref={honeypot}
          id="bx-ref"
          name={CONTACT.honeypot}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
        />
      </div>
      <p className={styles.notice} id="bx-send-notice" role="alert">
        {notice}
      </p>
      <p className={styles.reply} data-out data-pop>
        {reply ? (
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
