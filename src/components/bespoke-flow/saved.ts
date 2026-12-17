"use client";

import { useEffect, useRef } from "react";
import type { About } from "./about-answers";
import type { Details, Picture } from "./summary";
import type { Taste } from "./taste-answers";
import type { WhenAnswers } from "./when-answers";
import type { Where } from "./where-answers";

/** What a step holds before it is answered (its own state, as it is typed or picked). */
export type Drafts = {
  when?: WhenAnswers;
  idea?: { text: string; pictures: Picture[] };
  taste?: Taste;
  where?: Where;
  about?: About;
};

/**
 * The enquiry as far as it has got, kept in this tab (sessionStorage) so a refresh lands on the same step with
 * everything typed still there (Bohoka 2026-12-17: „ha ráfrissítünk … ne törlődjön ki … amit beírtunk”). Only this
 * tab's own copy of what the customer typed for the enquiry they asked to send; it goes once the enquiry is sent and
 * with the tab.
 */
export type Saved = {
  v: 1;
  step: number;
  answers: (string | null)[];
  details: Details;
  drafts: Drafts;
  formKey: string;
  editing: boolean;
};

const KEY = "bbl:bespoke-enquiry";

export function loadSaved(): Saved | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<Saved>;
    if (
      s.v !== 1 ||
      typeof s.step !== "number" ||
      !Array.isArray(s.answers) ||
      typeof s.details !== "object" ||
      s.details === null
    )
      return null;
    return {
      v: 1,
      step: s.step,
      answers: s.answers,
      details: s.details,
      drafts: s.drafts && typeof s.drafts === "object" ? s.drafts : {},
      formKey: typeof s.formKey === "string" ? s.formKey : "",
      editing: !!s.editing,
    };
  } catch {
    return null;
  }
}

export function save(s: Saved) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // (private mode or full: the enquiry still works, it is only not kept)
  }
}

export function clearSaved() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
}

/** A step tells the flow what it holds each time it changes (for `Drafts`). */
export function useDraft<T>(value: T, onDraft?: (value: T) => void) {
  const report = useRef(onDraft);
  useEffect(() => {
    report.current = onDraft;
  });
  useEffect(() => {
    report.current?.(value);
  }, [value]);
}
