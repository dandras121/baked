"use client";

import { useEffect, useRef, useState } from "react";
import { isMotionReduced } from "@/motion/reduced-motion";
import kids from "../../../public/bespoke/occasion-kids.webp";
import adults from "../../../public/bespoke/occasion-adults.webp";
import other from "../../../public/bespoke/occasion-else.webp";
import wedding from "../../../public/bespoke/occasion-wedding.webp";
import { usePhone } from "./frame";
import { BrideI, Moustache } from "./glyphs";
import { OCCASIONS, type OccasionId, partyColours } from "./steps";
import styles from "./occasion.module.css";

/** Chosen, the card grows a little and the title wears its joke this long before the step moves on (ms): on a touch
 *  screen there is no pointing, so this is where the joke is seen (Bohoka 2026-12-17: „1–1,5 másodperc”). */
export const HOLD_MS = 1200;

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
  const hold = useRef(0);
  useEffect(() => () => clearTimeout(hold.current), []);
  // The phone draws them one under another: Wedding, For adults, Kid's party, Something else (1911:14776).
  const phone = usePhone();
  const order = phone
    ? (["wedding", "adults", "kids", "else"] as const).map((id) =>
        OCCASIONS.find((o) => o.id === id)!,
      )
    : OCCASIONS;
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
        {order.map((o) => (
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
            // (pointing only: a finger's tap plays the joke once the card is chosen)
            onPointerEnter={(e) =>
              !chosen && e.pointerType === "mouse" && setHover(o.id)
            }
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
              const card = e.currentTarget;
              if (isMotionReduced()) return onChoose(o.id, card);
              // It grows 6 % with a soft spring (`scale`, beside the press's own transform: ANIM-07) and stays so
              // while the step leaves.
              card.animate(
                [
                  { scale: "1" },
                  { scale: "1.075", offset: 0.45 },
                  { scale: "1.05", offset: 0.75 },
                  { scale: "1.06" },
                ],
                {
                  duration: 640,
                  delay: 120,
                  easing: "cubic-bezier(0.3, 0, 0.3, 1)",
                  fill: "forwards",
                },
              );
              hold.current = window.setTimeout(
                () => onChoose(o.id, card),
                HOLD_MS,
              );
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
