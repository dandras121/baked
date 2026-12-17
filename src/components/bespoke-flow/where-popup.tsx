"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Overlay } from "@/components/ui/overlay";
import { PLACE_MAX, placeCheck } from "./where-answers";
import { usePopupKind } from "./frame";
import styles from "./where-popup.module.css";

/**
 * “Where to?” (1892:14732): a venue, a town or a postcode in one field (ANIM-05); under it, live, whether its
 * postcode district is inside the delivery area from Settings — never a block (“Further away? Send it anyway”).
 */
export function WherePopup({
  open,
  start,
  districts,
  chargePence,
  onAnswer,
  onClose,
  returnFocus,
}: {
  open: boolean;
  start: string;
  districts: string;
  chargePence: number;
  onAnswer: (place: string) => void;
  onClose: () => void;
  returnFocus: () => HTMLElement | null;
}) {
  const [text, setText] = useState(start);
  const [problem, setProblem] = useState<string | null>(null);
  const [seen, setSeen] = useState(open);
  // Each opening starts from the answer given, with no error.
  if (open !== seen) {
    setSeen(open);
    if (open) {
      setText(start);
      setProblem(null);
    }
  }
  const check = placeCheck(text, districts, chargePence);
  const done = () => {
    if (text.trim()) onAnswer(text.trim());
    else
      setProblem(
        "Not kept yet: write where the cake should go — a town or a postcode is fine.",
      );
  };
  const popupKind = usePopupKind();
  return (
    <Overlay
      open={open}
      onClose={onClose}
      title={
        <>
          Where to<span className={styles.qm}>?</span>
        </>
      }
      description="a venue, a town or just a postcode"
      kind={popupKind}
      returnFocus={returnFocus}
      classNames={{
        panel: styles.panel,
        title: styles.title,
        description: styles.sub,
        body: styles.body,
      }}
    >
      <div className={styles.field} data-writable>
        <input
          className={styles.input}
          aria-label="Where to"
          aria-describedby="bx-where-check bx-where-problem"
          maxLength={PLACE_MAX}
          value={text}
          autoComplete="off"
          onChange={(e) => {
            setText(e.target.value);
            setProblem(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              done();
            }
          }}
        />
      </div>
      <p id="bx-where-problem" className={styles.problem} role="alert">
        {problem}
      </p>
      <p
        id="bx-where-check"
        className={styles.check}
        data-inside={check ? check.inside : undefined}
        aria-live="polite"
      >
        {check?.line}
      </p>
      <p className={styles.further}>
        Further away? Send it anyway — I’ll tell you what’s possible.
      </p>
      <Button className={styles.done} onClick={done}>
        Done
      </Button>
    </Overlay>
  );
}
