"use client";

import { ViewTransition, type ReactNode } from "react";
import styles from "./page-shell.module.css";

/**
 * One page's content (the page entrance, page-entrance.ts; Bohoka 2026-12-13 / 12-14). A new page's frame mounting
 * is what makes React run the page change inside a view transition; the frame itself takes no part in it (every class
 * "none", so it is never captured on its own: a picture of a whole long page made Safari stall for most of a second).
 * The new page's screen rises over the old one as a whole (src/styles/page-entrance.css); where the entrance does not
 * run (menu, Back, checkout steps, a cake card, reduced motion) the transition is an instant swap.
 * The frame fills the main area and carries the page's background.
 */
export function EntranceFrame({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="none" exit="none" update="none" default="none">
      <div className={styles.pageBody}>{children}</div>
    </ViewTransition>
  );
}
