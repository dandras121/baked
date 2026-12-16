import { type FlowStep, stepperItems } from "./steps";
import styles from "./flow.module.css";

/**
 * The step indicator (1889:14538 “V2 · Bespoke progress”): a white bar, 64 design px from the sides; a step behind
 * shows the customer's answer by a violet tick, the current step dark and bold, the rest grey; the line between is
 * violet up to the current step, a hairline after it.
 */
export function Stepper({
  step,
  answers,
}: {
  step: FlowStep;
  answers: readonly (string | null | undefined)[];
}) {
  const items = stepperItems(step, answers);
  return (
    <nav className={styles.stepper} aria-label="Enquiry steps">
      <ol>
        {items.map((it) => (
          <li
            key={it.n}
            data-state={it.state}
            aria-current={it.state === "now" ? "step" : undefined}
          >
            {it.n > 1 && <span className={styles.line} aria-hidden />}
            <span className={styles.item}>
              <span className={styles.disc} aria-hidden>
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
                {it.text}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </nav>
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
