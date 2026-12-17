import styles from "./marks.module.css";

/**
 * The three question marks of a blank still to fill, one look on every step (Bohoka 2026-12-17: „mindenhol cseréld
 * át őket a legelsőnek használt kérdőjelre”): as on step 2 (Figma 1868:14476), the first leaning left and lower, the
 * middle upright and highest, the third leaning right; each grows 13 % and back in reading order (`first` is this
 * blank's first mark in that order). Sized by the font size its step gives it (`className`); `inline` sets it in a
 * line of text (the summary) instead of over a blank.
 */
export function Marks({
  first,
  className = "",
  inline,
  ...rest
}: {
  first: number;
  className?: string;
  inline?: boolean;
} & Omit<React.HTMLAttributes<HTMLSpanElement>, "children">) {
  return (
    <span
      className={`${styles.marks} ${inline ? styles.inline : ""} ${className}`}
      aria-hidden
      {...rest}
    >
      {[0, 1, 2].map((i) => (
        <span key={i} className={styles.mark}>
          <span style={{ "--i": first + i } as React.CSSProperties}>?</span>
        </span>
      ))}
    </span>
  );
}
