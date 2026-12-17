/**
 * The little jokes on the occasion step (Bohoka 2026-12-16), drawn to sit on a letter of any size (em units: they
 * scale with the type). The letter itself stays in the text (it is still read and copied); the drawing goes over it.
 */
import styles from "./occasion.module.css";

/** An “i” as a bride: the dot her head under a veil, the stem her gown. In the letter's colour (currentColor). */
export function BrideI({ className = "" }: { className?: string }) {
  return (
    <span className={`${styles.glyphBox} ${className}`}>
      <span className={styles.hiddenLetter}>i</span>
      <svg
        className={styles.bride}
        viewBox="0 0 70 140"
        aria-hidden
        focusable="false"
      >
        {/* the veil, from her head down behind her to the ground */}
        <path
          d="M28 16c17-9 33 16 36 50 2 27-1 53-4 74H49c3-26 2-52-5-80-4-14-9-24-16-44Z"
          fill="currentColor"
          opacity="0.28"
        />
        {/* the gown: a fitted bodice, a bell skirt to the ground */}
        <path
          d="M30 40h10l3 9c2 5 3 9 3 13H24c0-4 1-8 3-13l3-9ZM24 62h22c4 27 10 53 16 78H8c6-25 12-51 16-78Z"
          fill="currentColor"
        />
        {/* the neckline, the sash at her waist and the folds of the skirt */}
        <path
          d="M30 41c2 3 8 3 10 0M24 62h22M29 70c-2 22-6 46-11 68M41 70c2 22 6 46 11 68M35 72v66"
          fill="none"
          style={{ stroke: "var(--colour-white)" }}
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.6"
        />
        {/* a small bouquet at her waist */}
        <circle
          cx="30"
          cy="63"
          r="4.5"
          style={{ fill: "var(--colour-white)" }}
          opacity="0.8"
        />
        <circle
          cx="37"
          cy="65"
          r="4"
          style={{ fill: "var(--colour-white)" }}
          opacity="0.7"
        />
        <circle
          cx="33"
          cy="58"
          r="3.4"
          style={{ fill: "var(--colour-white)" }}
          opacity="0.7"
        />
        {/* her head (the i's dot) and a flower in her hair */}
        <circle cx="35" cy="27" r="10.5" fill="currentColor" />
        <circle
          cx="27"
          cy="18"
          r="3.6"
          style={{ fill: "var(--colour-white)" }}
          opacity="0.8"
        />
        <circle
          cx="31"
          cy="15"
          r="2.4"
          style={{ fill: "var(--colour-white)" }}
          opacity="0.8"
        />
      </svg>
    </span>
  );
}

/** A small brown handlebar moustache, set on the lower half of an “o”. */
export function Moustache({ className = "" }: { className?: string }) {
  return (
    <svg
      className={`${styles.moustache} ${className}`}
      viewBox="0 0 100 32"
      aria-hidden
      focusable="false"
    >
      <path
        d="M50 11C45 5 33 2 24 9 17 15 9 17 2 10c1 12 15 20 29 14 8-3 14-7 19-8 5 1 11 5 19 8 14 6 28-2 29-14-7 7-15 5-22-1-9-7-21-4-26 2Z"
        style={{ fill: "var(--colour-moustache)" }}
      />
    </svg>
  );
}
