"use client";

import { ViewTransition, type ReactNode } from "react";
import { readRenderingPath, wouldEnter } from "@/motion/page-entrance";
import styles from "./page-shell.module.css";

/**
 * One page's content (the page entrance, page-entrance.ts; Bohoka 2026-12-13 / 12-14). When the new page opens with
 * the entrance, its frame mounts inside a <ViewTransition>, which is what makes React run the page change in a view
 * transition; the frame itself takes no part in it (every class "none", so it is never captured on its own: a
 * picture of a whole long page made Safari stall for most of a second). The new page's screen rises over the old one
 * as a whole (src/styles/page-entrance.css).
 * Where the entrance does not run (menu, Back, checkout steps, a cake card, reduced motion) there is no view
 * transition at all: taking pictures of the old page first slowed the menu down on an iPhone (Bohoka 2026-12-14).
 * The frame fills the main area and carries the page's background.
 */
export function EntranceFrame({ children }: { children: ReactNode }) {
  const path = readRenderingPath();
  const frame = <div className={styles.pageBody}>{children}</div>;
  if (path === null || !wouldEnter(path)) return frame;
  return (
    <ViewTransition enter="none" exit="none" update="none" default="none">
      {frame}
    </ViewTransition>
  );
}
