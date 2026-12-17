"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/ui/pill";
import { formatPrice } from "@/lib/money";
import { fitLine } from "./fit";
import {
  BUDGET_MAX,
  BUDGET_STEP,
  budgetLine,
  deliveryLine,
  EMPTY_WHERE,
  type Handover,
  type Where,
  whereAnswered,
} from "./where-answers";
import { WherePopup } from "./where-popup";
import flow from "./flow.module.css";
import styles from "./where-step.module.css";

/** The settings step 5 words its lines from (§11.1; rule 11: never typed into the page). */
export type WhereSettings = {
  town: string;
  deliveryArea: string;
  districts: string;
  chargePence: number;
  minimumPence: number;
};

/** The widest the “To …” sentence may be (px at 1280), so a long place stays clear of the budget. */
const LINE_MAX = 600;

/**
 * Step 5, “Where & how much?” (1892:14603, note 1892:14741). On the left “Bring it to me” / “I’ll collect it from
 * Linda”: bringing it, the sentence “To ???.” opens “Where to?” and the place is written in (violet, underlined);
 * collecting, the sentence is “I’ll collect it in {town}.”. On the right the budget: a large number over a slider
 * from £0 to £1,000 in £50 steps (← → too), starting at £0 (answer 5), faint till it is moved, and “Not answered”
 * till then; under the bespoke minimum its line turns playful, never a block. “Let’s get to know eachother” opens
 * “Where to?” while there is no place (answer 4A), then goes on.
 */
export function WhereStep({
  settings,
  start,
  onDone,
}: {
  settings: WhereSettings;
  /** The answer given before (back from the summary): the step opens with it. */
  start?: Where;
  onDone: (w: Where) => void;
}) {
  const [w, setW] = useState<Where>(start ?? EMPTY_WHERE);
  const [open, setOpen] = useState(false);
  const sentence = useRef<HTMLButtonElement>(null);
  const pills = useRef<HTMLDivElement>(null);
  const collect = w.handover === "collect";

  useLayoutEffect(() => {
    // One design pixel, from the slider (400 wide as drawn).
    const slider = sentence.current
      ?.closest("[data-body]")
      ?.querySelector("input[type=range]");
    const u = ((slider as HTMLElement | null)?.offsetWidth ?? 400) / 400;
    fitLine(sentence.current, LINE_MAX, u);
  });

  const choose = (h: Handover) => setW((x) => ({ ...x, handover: h }));
  const next = () => {
    if (whereAnswered(w))
      onDone({ ...w, place: collect ? "" : w.place.trim() });
    else setOpen(true);
  };
  const budget = w.budget ?? 0;

  return (
    <div className={styles.step}>
      <h1
        id="bx-step-title"
        className={`${flow.stepTitle} ${styles.title}`}
        tabIndex={-1}
        data-out
        data-pop
      >
        <span>Where &amp;</span>{" "}
        <em>
          how much<span className={flow.qm}>?</span>
        </em>
      </h1>
      <p className={styles.sub} data-out data-pop>
        roughly is fine — we can talk it through later
      </p>

      <h2
        id="bx-where"
        className={`${styles.ask} ${styles.askWhere}`}
        data-out
        data-pop
      >
        <span>Where should</span>{" "}
        <em>
          it go<span className={flow.qm}>?</span>
        </em>
      </h2>
      <div
        ref={pills}
        className={styles.pills}
        role="group"
        aria-labelledby="bx-where"
        data-out
        data-pop
      >
        <Pill selected={w.handover === "bring"} onClick={() => choose("bring")}>
          Bring it to me
        </Pill>
        <Pill selected={collect} onClick={() => choose("collect")}>
          I’ll collect it from Linda
        </Pill>
      </div>
      {collect ? (
        <p className={styles.sentence} data-pop>
          I’ll collect it in{" "}
          <span className={styles.answer} data-answer="where">
            {settings.town}
          </span>
          .
        </p>
      ) : (
        <button
          ref={sentence}
          type="button"
          className={styles.sentence}
          onClick={() => {
            choose("bring");
            setOpen(true);
          }}
          data-pressable
          data-out
          data-pop
        >
          To{" "}
          {w.place ? (
            <span className={styles.answer} data-answer="where">
              {w.place}
            </span>
          ) : (
            <>
              <span className="visually-hidden">where</span>
              <span className={styles.blank} aria-hidden>
                ________
                <span className={styles.marks}>
                  {[0, 1, 2].map((i) => (
                    <span key={i} className={styles.mark}>
                      <span style={{ "--i": i } as React.CSSProperties}>?</span>
                    </span>
                  ))}
                </span>
              </span>
            </>
          )}
          <span aria-hidden>.</span>
          <span className="visually-hidden">
            {w.place ? " Change it." : " Fill it in."}
          </span>
        </button>
      )}
      {!collect && (
        <p className={styles.area} data-out data-pop>
          {deliveryLine(settings.deliveryArea, settings.chargePence)}
        </p>
      )}

      <h2
        id="bx-budget"
        className={`${styles.ask} ${styles.askBudget}`}
        data-out
        data-pop
      >
        <span>What’s your</span>{" "}
        <em>
          budget<span className={flow.qm}>?</span>
        </em>
      </h2>
      <output
        className={styles.amount}
        htmlFor="bx-budget-slider"
        data-moved={w.budget !== null || undefined}
        aria-hidden
        data-out
        data-pop
      >
        {formatPrice(budget)}
      </output>
      <div className={styles.budget} data-out data-pop>
        <input
          id="bx-budget-slider"
          className={styles.slider}
          type="range"
          min={0}
          max={BUDGET_MAX}
          step={BUDGET_STEP}
          value={budget}
          aria-labelledby="bx-budget"
          aria-valuetext={
            w.budget === null ? "not answered yet" : formatPrice(budget)
          }
          aria-describedby="bx-budget-line"
          style={
            {
              "--pct": `${(budget / BUDGET_MAX) * 100}%`,
            } as React.CSSProperties
          }
          onChange={(e) =>
            setW((x) => ({ ...x, budget: Number(e.target.value) }))
          }
        />
        <span className={styles.ends} aria-hidden>
          <span>£0</span>
          <span>{formatPrice(BUDGET_MAX)}</span>
        </span>
        <p id="bx-budget-line" className={styles.line} aria-live="polite">
          {budgetLine(w.budget, settings.minimumPence)}
        </p>
      </div>

      <div className={styles.next} data-out data-pop>
        <Button onClick={next}>Let’s get to know eachother</Button>
      </div>
      <WherePopup
        open={open}
        start={w.place}
        districts={settings.districts}
        chargePence={settings.chargePence}
        returnFocus={() => sentence.current ?? pills.current}
        onClose={() => setOpen(false)}
        onAnswer={(place) => {
          setW((x) => ({ ...x, handover: "bring", place }));
          setOpen(false);
        }}
      />
    </div>
  );
}
