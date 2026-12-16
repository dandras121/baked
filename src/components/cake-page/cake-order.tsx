"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import {
  LOGO_MARK_TICK_PEEK,
  LOGO_MARK_X_PEEK,
} from "@/components/design-images";
import type { LineView } from "@/db/draft-repo";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { TextField } from "@/components/ui/text-field";
import { formatPrice } from "@/lib/money";
import { capCopy, INSCRIPTION_MAX, LINE_COPY } from "@/lib/order-line";
import styles from "./cake-page.module.css";
import { LinkArrow } from "@/components/ui/link-arrow";

/** The inscription (V2 · Inscription field 606:2895): a plain heading, the field and its counter (Bohoka 2026-11-01: no preview, no hint line). */
export function InscriptionBlock({
  value,
  error,
  onChange,
}: {
  value: string;
  error?: string;
  onChange: (text: string) => void;
}) {
  return (
    <div className={styles.section} data-field="inscription">
      <TextField
        label="Inscription"
        labelStyle="heading"
        name="inscription"
        max={INSCRIPTION_MAX}
        counterMode="always"
        error={error}
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

/**
 * “Added to your order” (1096:9111 · A), as a clean white card (Bohoka 2026-12-16: „modern és letisztult, ne legyen
 * rajta túl sok fölösleges szöveg”): the heading, the cake just added, the two ways on and one short line. The rest of
 * the order is behind “My order”. The tick-eyed mascot peeks in head-down from the top-right corner, its plate always
 * outside the card. Focus goes to the heading.
 */
export function AddedPanel({
  lines,
  lineId,
  cleared = false,
}: {
  lines: LineView[];
  /** The line this cake became; without it, the newest line. */
  lineId?: number;
  /** The old order had been cleared after a day without changes (§10.2); this cake started a new one. */
  cleared?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // No scrolling to it: the page stays where it is (cake-page.tsx keeps the buttons in the place of Add).
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const line = lines.find((l) => l.id === lineId) ?? lines.at(-1);
  return (
    <section
      className={styles.addedCard}
      aria-labelledby="added-heading"
      data-added-card
    >
      <span className={styles.peekClip} aria-hidden>
        <Image
          className={styles.peek}
          src={LOGO_MARK_TICK_PEEK}
          alt=""
          width={139}
          height={150}
          unoptimized
          data-peek
        />
      </span>
      <h2
        id="added-heading"
        ref={heading}
        tabIndex={-1}
        className={styles.addedTitle}
      >
        {/* Two lines where it wraps: “Added” / “to your order” (Bohoka 2026-12-16). */}
        <span className={styles.keep}>Added</span>{" "}
        <span className={styles.keep}>to your order</span>
      </h2>
      {cleared && <Notice title={LINE_COPY.cleared} />}
      {line && (
        <div className={styles.addedLine} data-line={line.id}>
          <span className={styles.addedName}>
            {line.title}
            {line.options && (
              <span className={styles.lineOptions}>{line.options}</span>
            )}
          </span>
          <span className={styles.linePrice}>
            {formatPrice(line.pricePence)}
          </span>
        </div>
      )}
      <div className={styles.actions}>
        <ButtonLink href="/order/when" className={styles.grow}>
          Continue to date and delivery
          <LinkArrow />
        </ButtonLink>
        <ButtonLink href="/cakes" variant="outline">
          Add another cake
        </ButtonLink>
      </div>
      <p className={styles.addedNote}>Nothing is charged yet.</p>
    </section>
  );
}

/**
 * Over the cap (1199:9241 · C, the limit as a template): nothing was added. Bohoka 2026-12-16: the same clean card as
 * “Added to your order”, and the way on is the order itself (“Continue to date and delivery”), not an enquiry.
 */
export function CapPanel() {
  const heading = useRef<HTMLHeadingElement>(null);
  // No scrolling to it: the page stays where it is (cake-page.tsx keeps the button in the place of Add).
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const copy = capCopy();
  return (
    <section
      className={styles.addedCard}
      aria-labelledby="cap-heading"
      data-cap-card
    >
      <span className={styles.peekClip} aria-hidden>
        <Image
          className={styles.peek}
          src={LOGO_MARK_X_PEEK}
          alt=""
          width={139}
          height={150}
          unoptimized
          data-peek
        />
      </span>
      <h2
        id="cap-heading"
        ref={heading}
        tabIndex={-1}
        className={styles.addedTitle}
      >
        <span className={styles.keep}>Your order</span>{" "}
        <span className={styles.keep}>is full</span>
      </h2>
      <p className={styles.addedLine}>{copy.notAdded}</p>
      <div className={styles.actions}>
        <ButtonLink href="/order/when" className={styles.grow}>
          Continue to date and delivery
          <LinkArrow />
        </ButtonLink>
      </div>
      <p className={styles.addedNote}>Nothing is charged yet.</p>
    </section>
  );
}
