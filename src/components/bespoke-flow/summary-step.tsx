"use client";

import { useLayoutEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  type Bit,
  type Details,
  plusBits,
  replyLine,
  summaryLines,
  summaryRows,
} from "./summary";
import { usePhone } from "./frame";
import { CONTACT } from "@/lib/contact";
import { Marks } from "./marks";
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
  const step = useRef<HTMLDivElement>(null);
  const sentence = useRef<HTMLParagraphElement>(null);
  // The phone draws the answers as a list (1912:15023) and scrolls: nothing to fit there.
  const phone = usePhone();
  // One screen (Bohoka 2026-12-17): long answers may wrap the sentence onto more lines than drawn; then it is set a
  // little smaller till the whole step fits its frame again.
  useLayoutEffect(() => {
    const el = step.current;
    const s = sentence.current;
    if (!el || !s) return;
    s.style.removeProperty("--fit");
    if (phone) return;
    const frame = parseFloat(getComputedStyle(el).minHeight);
    let fit = 1;
    for (let i = 0; i < 6 && el.scrollHeight > frame + 1; i++) {
      fit *= 0.94;
      s.style.setProperty("--fit", fit.toFixed(3));
    }
  });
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
          <Marks first={i * 3} inline className={styles.marks} />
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
    <div ref={step} className={styles.step}>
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
      {phone ? (
        <ul className={styles.list} data-out data-pop>
          {summaryRows(details, town).map((r, i) => (
            <li key={r.key}>
              <button
                type="button"
                className={styles.row}
                data-answer={r.key}
                data-open={r.words ? undefined : ""}
                onClick={(e) => onChange(r.step, e.currentTarget)}
                data-pressable
              >
                <span className={styles.label}>{r.label}</span>
                <span className={styles.value}>
                  {r.words ?? (
                    <>
                      <Marks first={i * 3} inline className={styles.marks} />
                      <span className="visually-hidden">not answered yet</span>
                    </>
                  )}
                </span>
                <span className="visually-hidden">
                  {r.words ? " — change it" : " — fill it in"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p ref={sentence} className={styles.sentence} data-out data-pop>
            {lines.map((line, l) => (
              <span key={l} className={styles.line}>
                {line.map((p, k) => {
                  if (typeof p !== "string") {
                    // An answer keeps the stop or comma after it on its line (a button may end a line).
                    const next = line[k + 1];
                    const stop =
                      typeof next === "string"
                        ? /^[,.]/.exec(next)?.[0]
                        : undefined;
                    return stop ? (
                      <span key={k} className={styles.glue}>
                        {bit(p, n++)}
                        {stop}
                      </span>
                    ) : (
                      bit(p, n++)
                    );
                  }
                  const prev = line[k - 1];
                  const text =
                    prev && typeof prev !== "string" && /^[,.]/.test(p)
                      ? p.slice(1)
                      : p;
                  return text ? <span key={k}>{text}</span> : null;
                })}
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
        </>
      )}
      <div className={styles.note} data-out data-pop>
        <p className={styles.card}>
          All of this is only a rough description, I will help you through the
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
