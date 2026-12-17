"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { Overlay } from "@/components/ui/overlay";
import { Pill } from "@/components/ui/pill";
import {
  AVOID,
  avoidNeedsConsent,
  FILLINGS,
  kitchenLine,
  SPONGES,
  type Taste,
  type TasteBlank,
  toggleAvoid,
} from "./taste-answers";
import { usePopupKind } from "./frame";
import styles from "./taste-popups.module.css";

const ASK: Record<
  TasteBlank,
  { title: string; sub: string; options: readonly string[] }
> = {
  sponge: {
    title: "Which sponge",
    sub: "pick one — or let Linda choose",
    options: SPONGES,
  },
  filling: {
    title: "Which filling",
    sub: "pick one — or let Linda choose",
    options: FILLINGS,
  },
  avoid: {
    title: "Anything to avoid",
    sub: "choose all that apply",
    options: AVOID,
  },
};

const NOT_KEPT: Record<TasteBlank, string> = {
  sponge: "Not kept yet: pick a sponge — “Not sure yet” is fine too.",
  filling: "Not kept yet: pick a filling — “Not sure yet” is fine too.",
  avoid: "Not kept yet: choose what to avoid — or “Nothing”.",
};
const NO_CONSENT =
  "Not kept yet: tick the box so Linda may use this to make your cake safely.";

/**
 * The taste popups (1890:14651 “Which sponge?”, 1890:14671 “Which filling?”, 1890:14691 “Anything to avoid?”): the
 * answers as pills, “Done” keeps them. A sponge and a filling are one pill each (pressing the chosen one again lets
 * it go); what to avoid may be several, “Nothing” on its own, and anything but “Nothing” needs the consent box
 * (Decided D16, never ticked beforehand). Under it, the kitchen line from Settings.
 */
export function TastePopup({
  blank,
  taste,
  kitchen,
  onAnswer,
  onClose,
  returnFocus,
}: {
  /** The popup that is open, or null. */
  blank: TasteBlank | null;
  taste: Taste;
  kitchen: string[];
  onAnswer: (answer: Partial<Taste>) => void;
  onClose: () => void;
  returnFocus: () => HTMLElement | null;
}) {
  const [shown, setShown] = useState<TasteBlank>(blank ?? "sponge");
  const [picked, setPicked] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [consentProblem, setConsentProblem] = useState<string | null>(null);
  const [seen, setSeen] = useState<TasteBlank | null>(blank);
  // Each opening starts from the answer given, with no error.
  if (blank !== seen) {
    setSeen(blank);
    if (blank) {
      setShown(blank);
      setPicked(
        blank === "avoid" ? taste.avoid : taste[blank] ? [taste[blank]!] : [],
      );
      setConsent(taste.consent);
      setProblem(null);
      setConsentProblem(null);
    }
  }
  const ask = ASK[shown];
  const many = shown === "avoid";
  const needsConsent = many && avoidNeedsConsent(picked);

  const press = (o: string) => {
    setProblem(null);
    if (many) setPicked((p) => toggleAvoid(p, o));
    else setPicked((p) => (p[0] === o ? [] : [o]));
  };
  const done = () => {
    if (!picked.length) return setProblem(NOT_KEPT[shown]);
    if (!many) return onAnswer({ [shown]: picked[0] });
    if (needsConsent && !consent) return setConsentProblem(NO_CONSENT);
    onAnswer({ avoid: picked, consent: needsConsent && consent });
  };

  const popupKind = usePopupKind();
  return (
    <Overlay
      open={blank !== null}
      onClose={onClose}
      title={
        <>
          {ask.title}
          <span className={styles.qm}>?</span>
        </>
      }
      description={ask.sub}
      kind={popupKind}
      returnFocus={returnFocus}
      classNames={{
        panel: styles.panel,
        title: styles.title,
        description: styles.sub,
        body: styles.body,
      }}
    >
      <div
        className={styles.pills}
        role="group"
        aria-label={ask.title}
        aria-describedby="bx-taste-problem"
      >
        {ask.options.map((o) => (
          <Pill key={o} selected={picked.includes(o)} onClick={() => press(o)}>
            {o}
          </Pill>
        ))}
      </div>
      <p id="bx-taste-problem" className={styles.problem} role="alert">
        {problem}
      </p>
      {needsConsent && (
        <Checkbox
          className={styles.consent}
          label="I agree to Linda using this to make my cake safely."
          checked={consent}
          error={consentProblem}
          onChange={(e) => {
            setConsent(e.target.checked);
            setConsentProblem(null);
          }}
        />
      )}
      {many && <p className={styles.kitchen}>{kitchenLine(kitchen)}</p>}
      <Button className={styles.done} onClick={done}>
        Done
      </Button>
    </Overlay>
  );
}
