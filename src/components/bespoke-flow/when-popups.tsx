"use client";

import { useEffect, useRef, useState } from "react";
import { DayPicker } from "@/components/checkout/day-picker";
import { Button } from "@/components/ui/button";
import { Overlay } from "@/components/ui/overlay";
import { dateWarning } from "@/lib/bespoke";
import { londonDate, type CalendarDate } from "@/lib/london-time";
import { sliderDrag } from "./slider-drag";
import { Rolling } from "./rolling";
import { bespokeMonths, PEOPLE_MAX } from "./when-answers";
import { usePopupKind } from "./frame";
import styles from "./when-popups.module.css";

/** A popup's error under its control (SITE-FLOWS §0.5 rule 5: what did not happen and what to do). */
function Problem({ id, text }: { id: string; text: string | null }) {
  return (
    <p id={id} className={styles.problem} role="alert">
      {text}
    </p>
  );
}

/**
 * “For how many?” (1868:14742): the number, large, over a slider from 0 to 150 (answer 1A); “That’s my answer”
 * keeps it. 0 is no answer yet: the button says so instead of keeping it.
 */
export function PeoplePopup({
  open,
  start,
  onAnswer,
  onClose,
  returnFocus,
}: {
  open: boolean;
  start: number | null;
  onAnswer: (people: number) => void;
  onClose: () => void;
  returnFocus: () => HTMLElement | null;
}) {
  const [n, setN] = useState(start ?? 0);
  const [problem, setProblem] = useState<string | null>(null);
  const [seen, setSeen] = useState(open);
  // Each opening starts from the answer given (or 0), with no error.
  if (open !== seen) {
    setSeen(open);
    if (open) {
      setN(start ?? 0);
      setProblem(null);
    }
  }
  const popupKind = usePopupKind();
  return (
    <Overlay
      open={open}
      onClose={onClose}
      title={
        <>
          For how many<span className={styles.qm}>?</span>
        </>
      }
      kind={popupKind}
      returnFocus={returnFocus}
      classNames={{
        panel: `${styles.panel} ${styles.people}`,
        title: styles.title,
        body: styles.body,
      }}
    >
      <output className={styles.count} htmlFor="bx-people" aria-hidden>
        <Rolling value={String(n)} />
      </output>
      <input
        id="bx-people"
        className={styles.slider}
        type="range"
        min={0}
        max={PEOPLE_MAX}
        step={1}
        value={n}
        aria-label="How many people"
        aria-valuetext={`${n} ${n === 1 ? "person" : "people"}`}
        aria-describedby="bx-people-problem"
        onChange={(e) => {
          setN(Number(e.target.value));
          setProblem(null);
        }}
        {...sliderDrag(0, PEOPLE_MAX, 1, (v) => {
          setN(v);
          setProblem(null);
        })}
      />
      <Problem id="bx-people-problem" text={problem} />
      <Button
        className={styles.answer}
        onClick={() => {
          if (n > 0) onAnswer(n);
          else
            setProblem(
              "Not kept yet: slide to about how many people — a rough number is fine.",
            );
        }}
      >
        That’s my answer
      </Button>
    </Overlay>
  );
}

/**
 * “When?” (1868:14611): the month calendar as on the order's step 2 (DayPicker), every day from tomorrow to two
 * years ahead (§7.1); “Dial that!” keeps the day. A day inside the bespoke lead time keeps the calm §7.1 line under
 * the calendar; it never blocks.
 */
export function DatePopup({
  open,
  start,
  occasion,
  leadWeeks,
  onAnswer,
  onClose,
  returnFocus,
}: {
  open: boolean;
  start: CalendarDate | null;
  occasion: string;
  leadWeeks: number;
  onAnswer: (date: CalendarDate) => void;
  onClose: () => void;
  returnFocus: () => HTMLElement | null;
}) {
  const [chosen, setChosen] = useState(start);
  const [problem, setProblem] = useState<string | null>(null);
  const [seen, setSeen] = useState(open);
  // Today is the browser's London date, read as the popup opens (the page itself may have been built earlier).
  const [today, setToday] = useState<CalendarDate | null>(null);
  if (open !== seen) {
    setSeen(open);
    if (open) {
      setChosen(start);
      setProblem(null);
      setToday(londonDate(new Date()));
    }
  }
  const calendar = today ? bespokeMonths(today) : null;
  // The calendar's day takes the focus (the chosen one, or the first that can be chosen), not the month buttons.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() =>
      box.current
        ?.querySelector<HTMLElement>("[data-shown] input[tabindex='0']")
        ?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [open]);
  const first = calendar
    ? Math.max(
        0,
        calendar.months.findIndex((m) =>
          chosen ? chosen.startsWith(m.key) : m.open,
        ),
      )
    : 0;
  const warning =
    chosen && today
      ? dateWarning({ date: chosen, occasion }, today, leadWeeks)
      : null;
  const popupKind = usePopupKind();
  return (
    <Overlay
      open={open}
      onClose={onClose}
      title={
        <>
          When<span className={styles.qm}>?</span>
        </>
      }
      kind={popupKind}
      returnFocus={returnFocus}
      classNames={{
        panel: `${styles.panel} ${styles.when}`,
        title: styles.title,
        body: styles.body,
      }}
    >
      {calendar && (
        <div ref={box} className={styles.calendar}>
          <DayPicker
            months={calendar.months}
            start={first}
            chosen={chosen}
            onChoose={(d) => {
              setChosen(d);
              setProblem(null);
            }}
            longDates={calendar.longDates}
            legend="Day of the event"
            caption={warning?.line ?? "Greyed-out days have passed."}
          />
          <Problem id="bx-date-problem" text={problem} />
        </div>
      )}
      <Button
        className={styles.answer}
        onClick={() => {
          if (chosen) onAnswer(chosen);
          else
            setProblem(
              "Not kept yet: pick the day in the calendar — a rough date is fine.",
            );
        }}
      >
        Dial that!
      </Button>
    </Overlay>
  );
}
