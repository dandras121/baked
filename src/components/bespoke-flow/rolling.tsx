"use client";

import { useState } from "react";
import styles from "./rolling.module.css";

/**
 * A number that changes live (the sliders' people and budget, the idea's characters left; Bohoka 2026-12-17): only
 * the figures that change roll — the old one goes up and away, the new one comes up from below into its place
 * (10 → 12: the 1 stays, the 0 rolls to a 2). Figures line up from the right, as a counter's do. The old figure is
 * drawn by CSS (not in the text), so the number reads as it is. Transform and opacity only; reduced motion: instant.
 */
export function Rolling({ value }: { value: string }) {
  const [shown, setShown] = useState(value);
  const [was, setWas] = useState(value);
  const [turn, setTurn] = useState(0);
  if (value !== shown) {
    setWas(shown);
    setShown(value);
    setTurn(turn + 1);
  }
  const len = Math.max(value.length, was.length);
  // The character `i` places from the right end (“” where the number is shorter).
  const from = (s: string, i: number) => s[s.length - 1 - i] ?? "";
  const slots = Array.from({ length: len }, (_, k) => len - 1 - k);
  return (
    <span className={styles.rolling}>
      {slots.map((i) => {
        const now = from(value, i);
        const old = from(was, i);
        const rolls = now !== old;
        return (
          <span key={i} className={styles.slot}>
            {rolls && old && (
              <span key={`o${turn}`} className={styles.out} data-c={old} />
            )}
            <span
              key={rolls ? `i${turn}` : "still"}
              className={rolls ? styles.in : undefined}
            >
              {now}
            </span>
          </span>
        );
      })}
    </span>
  );
}
