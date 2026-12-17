"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useDraft } from "./saved";
import { NextButton } from "./next-button";
import { Pill } from "@/components/ui/pill";
import { formatPrice } from "@/lib/money";
import { Marks } from "./marks";
import { sliderDrag } from "./slider-drag";
import { Rolling } from "./rolling";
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
import { frameWidth } from "./frame";
import { fitLine } from "./fit";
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

/** The widest the sentence may be (px at 1280): it never runs past the middle of the screen, 24 short of it, so it
 *  stays clear of the budget (Bohoka 2026-12-17). Wider, it takes two lines; only if two are not enough is it set
 *  smaller. */
const LINE_MAX = 640 - 24 - 127;
/** On the upright tablet the sentence sits on its card (594 wide, wider than drawn), 20 in from either side. */
const LINE_MAX_TABLET = 594 - 40;
/** On the phone: the column (402 − 2 × 20). */
const LINE_MAX_PHONE = 362;
/** Two lines at most, of 1.35 line height (where-step.module.css: room for the underline between them). */
const TWO_LINES = 2 * 1.35;

/**
 * Step 5, “Where & how much?” (1892:14603, note 1892:14741). On the left “Bring it to me” / “I’ll collect it from
 * Linda”: bringing it, the sentence “To ???.” opens “Where to?” and the place is written in (violet, underlined);
 * collecting, the sentence is “I’ll collect it in {town}.”. On the right the budget: a large number over a slider
 * from £0 to £1,000 in £50 steps (← → too), starting at £0 (answer 5), faint till it is moved, and “Not answered”
 * till then; under the bespoke minimum its line turns playful, never a block. “Let’s get to know each other” opens
 * “Where to?” while there is no place (answer 4A), then goes on.
 */
export function WhereStep({
  settings,
  start,
  onDone,
  onDraft,
}: {
  settings: WhereSettings;
  /** The answer given before (back from the summary): the step opens with it. */
  start?: Where;
  onDone: (w: Where) => void;
  /** What the step holds as it changes (kept over a refresh: saved.ts). */
  onDraft?: (value: Where) => void;
}) {
  const [w, setW] = useState<Where>(start ?? EMPTY_WHERE);
  useDraft(w, onDraft);
  const [open, setOpen] = useState(false);
  const sentence = useRef<HTMLElement>(null);
  const pills = useRef<HTMLDivElement>(null);
  const collect = w.handover === "collect";

  useLayoutEffect(() => {
    // One design pixel, from the slider (400 wide as drawn; 342 on the upright tablet, 300 on the phone).
    const fw = frameWidth();
    const tablet = fw === 834;
    const phone = fw === 402;
    const drawn = phone ? 300 : tablet ? 342 : 400;
    const slider = sentence.current
      ?.closest("[data-body]")
      ?.querySelector("input[type=range]");
    const u = ((slider as HTMLElement | null)?.offsetWidth ?? drawn) / drawn;
    const el = sentence.current;
    if (!el) return;
    el.removeAttribute("data-two");
    el.removeAttribute("data-long");
    el.style.removeProperty("--fit");
    const max = phone ? LINE_MAX_PHONE : tablet ? LINE_MAX_TABLET : LINE_MAX;
    if (el.offsetWidth <= max * u + 0.5) return;
    // On the tablet's card (and the phone) a line a little too wide is first set a little smaller (Fraunces draws a smaller size
    // wider): two lines only for what one cannot hold at 0.85.
    if ((tablet || phone) && (max * u) / el.offsetWidth >= 0.85) {
      fitLine(el, max, u);
      return;
    }
    // Two lines, each no wider than LINE_MAX; smaller only while they do not fit.
    el.setAttribute("data-two", "");
    // A word longer than a line breaks anywhere, going on right after “To” (Bohoka 2026-12-17: it ran over).
    if (el.scrollWidth > el.clientWidth + 1) el.setAttribute("data-long", "");
    let fit = 1;
    // (a place may be 200 characters, one word or many: small steps down till two lines hold it)
    for (let i = 0; i < 32; i++) {
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (
        // (the line boxes' height: the underline and the descenders may hang below them)
        el.offsetHeight <= size * TWO_LINES + 1 &&
        el.scrollWidth <= el.clientWidth + 1
      )
        break;
      fit *= 0.92;
      el.style.setProperty("--fit", fit.toFixed(3));
    }
  });

  const choose = (h: Handover) => setW((x) => ({ ...x, handover: h }));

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

      {/* The upright tablet sets each half on a white card (1905:15368, 1905:15371); not drawn elsewhere. */}
      <div className={styles.card} aria-hidden data-out data-pop />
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
        <p
          ref={sentence as React.RefObject<HTMLParagraphElement>}
          className={styles.sentence}
          data-pop
        >
          I’ll collect it in{" "}
          <span className={styles.answer} data-answer="where">
            {settings.town}
          </span>
          .
        </p>
      ) : (
        <button
          ref={sentence as React.RefObject<HTMLButtonElement>}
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
                <Marks first={0} className={styles.marks} />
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

      <div
        className={`${styles.card} ${styles.cardBudget}`}
        aria-hidden
        data-out
        data-pop
      />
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
        <Rolling value={formatPrice(budget)} />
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
          {...sliderDrag(0, BUDGET_MAX, BUDGET_STEP, (v) =>
            setW((x) => ({ ...x, budget: v })),
          )}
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
        <NextButton
          ready={whereAnswered(w)}
          onGo={() => onDone({ ...w, place: collect ? "" : w.place.trim() })}
          onWait={() => setOpen(true)}
        >
          Let’s get to know each other
        </NextButton>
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
