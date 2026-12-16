import type { ReactNode } from "react";
import { HeroSlider } from "./hero-slider";
import styles from "./hero.module.css";

/**
 * One hero slide: a picture and an optional text layer on top (§4.1: a generic container). Without a picture it is
 * an empty grey slot (the placeholder colour).
 */
export function HeroSlide({
  picture,
  children,
  shade = 0,
}: {
  picture?: ReactNode;
  children?: ReactNode;
  /** The grey of an empty slide: each placeholder its own, so a slide change shows (Bohoka 2026-12-16). */
  shade?: number;
}) {
  return (
    <div className={styles.frame} data-shade={shade % 3}>
      {picture && <div className={styles.picture}>{picture}</div>}
      {children && <div className={styles.layer}>{children}</div>}
    </div>
  );
}

/**
 * The Home hero (§4.1, UI-06). Every slide is an empty grey placeholder until the real slides come: the designed
 * hero (photo, wordmark, question, buttons) is not shown anywhere (Bohoka 2026-12-16). Live: one slide, without
 * dashes or timer; previews and development: three, so the slider can be tried.
 */
export function Hero({ placeholders }: { placeholders: boolean }) {
  const slides = Array.from({ length: placeholders ? 3 : 1 }, (_, i) => (
    <HeroSlide key={i} shade={i} />
  ));
  return (
    <section
      className={styles.hero}
      aria-label="Welcome"
      data-testid="hero"
      data-slides={slides.length}
    >
      {/* The page's heading: not drawn, read out only. */}
      <h1 className="visually-hidden">Baked by Linda</h1>
      <HeroSlider slides={slides} />
    </section>
  );
}
