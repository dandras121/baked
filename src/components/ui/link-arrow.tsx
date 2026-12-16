import styles from "./link-arrow.module.css";

/**
 * The arrow of every link and link-like button on the public site: the chevron of Home's “View the whole
 * collection” (1385:10050), in place of the typed → and ← (Bohoka 2026-12-16: „azt a nyilat használjuk … középre
 * igazítva”). It scales with the text and sits on its optical middle; `back` turns it round, before the words.
 * Hidden from screen readers: the words are the name.
 */
export function LinkArrow({ back = false }: { back?: boolean }) {
  return (
    <span className={styles.wrap} data-back={back || undefined} aria-hidden>
      <svg viewBox="0 0 3.9 6.8" className={styles.arrow} focusable="false">
        <path
          d="M0.5 0.5L3.4 3.4L0.5 6.3"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
