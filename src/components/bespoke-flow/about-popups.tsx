"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Overlay } from "@/components/ui/overlay";
import { Pill } from "@/components/ui/pill";
import { LIMITS } from "@/lib/bespoke";
import {
  type About,
  type ContactProblems,
  contactProblems,
  nameProblem,
} from "./about-answers";
import { usePopupKind } from "./frame";
import styles from "./about-popups.module.css";

/** A labelled field as drawn (1893:14760: the small capitals over a 450 × 52 box; ANIM-05), its error under it. */
function Field({
  id,
  label,
  error,
  ...input
}: {
  id: string;
  label: string;
  error?: string | null;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={styles.group}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <div
        className={styles.field}
        data-writable
        data-invalid={error ? true : undefined}
      >
        <input
          {...input}
          id={id}
          className={styles.input}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
      </div>
      <FieldError id={`${id}-error`} message={error} className={styles.error} />
    </div>
  );
}

function Popup({
  open,
  title,
  sub,
  onClose,
  returnFocus,
  onDone,
  children,
}: {
  open: boolean;
  title: ReactNode;
  sub: string;
  onClose: () => void;
  returnFocus: () => HTMLElement | null;
  onDone: () => void;
  children: ReactNode;
}) {
  const popupKind = usePopupKind();
  return (
    <Overlay
      open={open}
      onClose={onClose}
      title={title}
      description={sub}
      kind={popupKind}
      returnFocus={returnFocus}
      classNames={{
        panel: styles.panel,
        title: styles.title,
        description: styles.sub,
        body: styles.body,
      }}
    >
      <form
        className={styles.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          onDone();
        }}
      >
        {children}
        <Button type="submit" className={styles.done}>
          Done
        </Button>
      </form>
    </Overlay>
  );
}

/** “Your name?” (1893:14756): first and last, 2–80 characters. */
export function NamePopup({
  open,
  start,
  onAnswer,
  onClose,
  returnFocus,
}: {
  open: boolean;
  start: string;
  onAnswer: (name: string) => void;
  onClose: () => void;
  returnFocus: () => HTMLElement | null;
}) {
  const [name, setName] = useState(start);
  const [problem, setProblem] = useState<string | null>(null);
  const [seen, setSeen] = useState(open);
  // Each opening starts from the answer given, with no error.
  if (open !== seen) {
    setSeen(open);
    if (open) {
      setName(start);
      setProblem(null);
    }
  }
  return (
    <Popup
      open={open}
      title={
        <>
          Your name<span className={styles.qm}>?</span>
        </>
      }
      sub="first and last, please"
      onClose={onClose}
      returnFocus={returnFocus}
      onDone={() => {
        const p = nameProblem(name);
        if (p) setProblem(p);
        else onAnswer(name.trim());
      }}
    >
      <Field
        id="bx-name"
        label="Full name"
        autoComplete="name"
        maxLength={LIMITS.nameMax * 2}
        value={name}
        error={problem}
        onChange={(e) => {
          setName(e.target.value);
          setProblem(null);
        }}
      />
    </Popup>
  );
}

/** “How can I reach you?” (1893:14764): e-mail and phone, one is enough; ringing back needs the phone. */
export function ContactPopup({
  open,
  start,
  onAnswer,
  onClose,
  returnFocus,
}: {
  open: boolean;
  start: About;
  onAnswer: (a: Pick<About, "email" | "phone" | "callMe">) => void;
  onClose: () => void;
  returnFocus: () => HTMLElement | null;
}) {
  const [a, setA] = useState(start);
  const [problems, setProblems] = useState<ContactProblems>({});
  const [seen, setSeen] = useState(open);
  if (open !== seen) {
    setSeen(open);
    if (open) {
      setA(start);
      setProblems({});
    }
  }
  const set = (k: "email" | "phone" | "callMe", v: string | boolean) => {
    setA((x) => ({ ...x, [k]: v }));
    setProblems({});
  };
  return (
    <Popup
      open={open}
      title={
        <>
          How can I reach you<span className={styles.qm}>?</span>
        </>
      }
      sub="one of the two is enough"
      onClose={onClose}
      returnFocus={returnFocus}
      onDone={() => {
        const p = contactProblems(a);
        if (Object.keys(p).length) setProblems(p);
        else
          onAnswer({
            email: a.email.trim(),
            phone: a.phone.trim(),
            callMe: a.callMe,
          });
      }}
    >
      <Field
        id="bx-email"
        label="Email"
        type="email"
        autoComplete="email"
        maxLength={254}
        value={a.email}
        error={problems.email}
        onChange={(e) => set("email", e.target.value)}
      />
      <Field
        id="bx-phone"
        label="Phone"
        type="tel"
        autoComplete="tel"
        maxLength={40}
        value={a.phone}
        error={problems.phone}
        onChange={(e) => set("phone", e.target.value)}
      />
      <Pill
        className={styles.call}
        selected={a.callMe}
        onClick={() => set("callMe", !a.callMe)}
      >
        I’d rather talk it through on the phone
      </Pill>
      <p className={styles.problem} role="alert">
        {problems.contact}
      </p>
    </Popup>
  );
}
