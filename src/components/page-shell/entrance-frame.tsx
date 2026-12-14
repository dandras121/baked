import type { ReactNode } from "react";
import styles from "./page-shell.module.css";

/** One page's content: fills the main area and carries the page's background (the page entrance: page-entrance.tsx). */
export function EntranceFrame({ children }: { children: ReactNode }) {
  return <div className={styles.pageBody}>{children}</div>;
}
