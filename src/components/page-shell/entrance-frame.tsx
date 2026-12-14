"use client";

import { ViewTransition, type ReactNode } from "react";
import { readRenderingPath, wouldEnter } from "@/motion/page-entrance";
import styles from "./page-shell.module.css";

/**
 * One page's content, the part that rises in (page-entrance.ts; Bohoka 2026-12-13 / 12-14). React starts a view
 * transition when a new page mounts or is shown again with the class `page-entrance`: the old page stays on screen
 * and this frame slides up over it (src/styles/page-entrance.css). Where the entrance does not run (menu, Back,
 * checkout steps, a cake card, reduced motion) every class is "none" and the transition React still starts is an
 * instant swap (page-entrance.css).
 * The frame fills the main area and carries the page's background, so nothing of the old page shows through it.
 */
export function EntranceFrame({ children }: { children: ReactNode }) {
  const path = readRenderingPath();
  const enter = path !== null && wouldEnter(path) ? "page-entrance" : "none";
  return (
    <ViewTransition enter={enter} exit="none" update="none" default="none">
      <div className={styles.pageBody}>{children}</div>
    </ViewTransition>
  );
}
