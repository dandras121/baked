"use client";

import { useState } from "react";
import kids from "../../../public/bespoke/occasion-kids.webp";
import adults from "../../../public/bespoke/occasion-adults.webp";
import other from "../../../public/bespoke/occasion-else.webp";
import wedding from "../../../public/bespoke/occasion-wedding.webp";
import { BrideI, Moustache } from "./glyphs";
import { OCCASIONS, type OccasionId, partyColours } from "./steps";
import styles from "./occasion.module.css";

const PICTURES: Record<OccasionId, { src: string }> = {
  wedding,
  kids,
  adults,
  else: other,
};

/**
 * Step 1, “The occasion.” (1867:14474): four illustrated cards, each named in the same type and place as “For
 * adults”. Pointing at one (or tabbing to it) grows it as every button does (ANIM-07, 10 %), zooms its picture 10 %,
 * and plays its joke on the title (Bohoka 2026-12-16): Wedding — the title in Wedding's colours, its “i” a bride;
 * Kid's party — the title in party colours; For adults — the title in the card's ink, the first “o” grows a moustache; Something else — the full
 * stop turns into a question mark. Opacity and transform only; reduced motion = at once (occasion.module.css).
 */
export function OccasionStep({
  onChoose,
}: {
  onChoose: (id: OccasionId, card: HTMLElement) => void;
}) {
  const [hover, setHover] = useState<OccasionId | null>(null);
  const [chosen, setChosen] = useState(false);
  return (
    <div className={styles.step} data-hover={hover ?? undefined}>
      <h1
        id="bx-step-title"
        // (the letters sit in separate boxes, which screen readers may read apart)
        aria-label="The occasion."
        className={styles.title}
        tabIndex={-1}
        data-out
        data-pop
      >
        <span className={styles.base}>
          <TitleText />
        </span>
        <span className={`${styles.layer} ${styles.weddingLayer}`} aria-hidden>
          <TitleText look="wedding" />
        </span>
        <span className={`${styles.layer} ${styles.kidsLayer}`} aria-hidden>
          <TitleText look="kids" />
        </span>
        <span className={`${styles.layer} ${styles.adultsLayer}`} aria-hidden>
          <TitleText look="adults" />
        </span>
      </h1>
      <div
        className={styles.cards}
        role="group"
        aria-labelledby="bx-step-title"
      >
        {OCCASIONS.map((o) => (
          <button
            key={o.id}
            type="button"
            className={styles.card}
            data-pressable
            data-occasion={o.id}
            aria-label={o.label}
            data-out
            data-pop
            aria-disabled={chosen || undefined}
            onPointerEnter={() => !chosen && setHover(o.id)}
            onPointerLeave={() =>
              !chosen && setHover((h) => (h === o.id ? null : h))
            }
            onFocus={(e) => {
              if (!chosen && e.currentTarget.matches(":focus-visible"))
                setHover(o.id);
            }}
            onBlur={() => !chosen && setHover((h) => (h === o.id ? null : h))}
            onClick={(e) => {
              // Once chosen the step leaves; the chosen card's joke stays on till it has gone.
              if (chosen) return;
              setChosen(true);
              setHover(o.id);
              onChoose(o.id, e.currentTarget);
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a hashed static file, drawn at one size */}
            <img
              className={styles.picture}
              src={PICTURES[o.id].src}
              alt=""
              width={352}
              height={206}
            />
            <span className={`${styles.label} ${styles[o.id]}`}>
              <CardLabel id={o.id} />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** A card's name: Wedding's “i” the bride, Kid's party letter by letter, a moustache on For adults' “o”. */
function CardLabel({ id }: { id: OccasionId }) {
  if (id === "wedding")
    return (
      <>
        Wedd
        <BrideI className={styles.red} />
        ng
      </>
    );
  if (id === "kids") return <Coloured text="Kid’s party" />;
  if (id === "adults")
    return (
      <>
        F
        <span className={styles.oBox}>
          o<Moustache className={styles.moustacheOn} />
        </span>
        r adults
      </>
    );
  // On two lines, as drawn: on one, “else” ran over the picture's question mark.
  return (
    <>
      Something <br />
      else...
    </>
  );
}

function Coloured({ text }: { text: string }) {
  const colours = partyColours(text);
  return (
    <>
      {[...text].map((ch, i) => (
        <span key={i} style={colours[i] ? { color: colours[i]! } : undefined}>
          {ch}
        </span>
      ))}
    </>
  );
}

const TITLE = "The occasion.";
const O_AT = 4; // the first “o” of occasion
const I_AT = 9;
const DOT_AT = 12;

/**
 * “The occasion.” in one of its looks, letter for letter the same boxes in each (so the copies lie exactly over one
 * another): the plain one carries the question mark (Something else); the Wedding, Kid's party and For adults (with
 * the moustache) looks are whole copies laid over it.
 */
function TitleText({ look }: { look?: "wedding" | "kids" | "adults" }) {
  const party = partyColours(TITLE);
  const colour = (i: number) =>
    look === "kids"
      ? party[i]
      : look === "wedding"
        ? "var(--colour-wedding-ink)"
        : look === "adults"
          ? "var(--colour-adults-ink)"
          : i < 3
            ? "var(--colour-display)"
            : "var(--colour-accent)";
  const letter = (i: number) => {
    const c = colour(i);
    return (
      <span key={i} style={c ? { color: c } : undefined}>
        {TITLE[i]}
      </span>
    );
  };
  const out = [];
  for (let i = 0; i < TITLE.length; i++) {
    if (i === O_AT)
      out.push(
        <span key={i} className={styles.oBox}>
          {letter(i)}
          {look === "adults" && <Moustache />}
        </span>,
      );
    else if (i === I_AT)
      out.push(
        look === "wedding" ? (
          <BrideI key={i} className={styles.red} />
        ) : (
          <span key={i} className={styles.iBox}>
            {letter(i)}
          </span>
        ),
      );
    else if (i === DOT_AT)
      out.push(
        <span key={i} className={styles.dotBox}>
          <span className={look ? undefined : styles.dot}>{letter(i)}</span>
          {!look && (
            <span className={styles.qmark} aria-hidden>
              ?
            </span>
          )}
        </span>,
      );
    else out.push(letter(i));
  }
  return <>{out}</>;
}
