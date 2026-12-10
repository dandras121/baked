import NextLink from "next/link";
import { ButtonLink } from "@/components/ui/button";
import type { CakeCardData } from "@/lib/home-content";
import styles from "./cake-card.module.css";

/**
 * The cake card (§4.1, §4.2; desktop 1776:12902, tablet 1776:12914, phone catalogue 1777:12902, phone Home
 * 1777:12926). View and the cake name go to the cake page; the rest of the card is not a link — except on the phone,
 * where the card has no View and is a link as a whole (Bohoka 2026-12-10). The picture: the card video's still
 * first frame in the closed crop when Linda gave one, else the main photo (the placeholder until photos arrive). The
 * card never opens in place: the corner button and its video are gone (ANIM-11 removed, Bohoka 2026-12-10).
 */
export function CakeCard({
  cake,
  variant = "home",
}: {
  cake: CakeCardData;
  /** home: the Home row (274 wide on the phone); catalogue: the full range (two columns on the phone). */
  variant?: "home" | "catalogue";
}) {
  const href = `/cakes/${cake.slug}`;

  return (
    <article
      className={styles.card}
      data-variant={variant}
      data-cake-card
      // Phone: the whole card is the link and presses like a button (Bohoka 2026-12-10); from 768 px up View is
      // the button and the card stays still (src/motion/interactions.ts).
      data-pressable-phone=""
    >
      <div className={styles.picture}>
        <div className={styles.media} data-media>
          {/* Without a card video: the main photo at Linda's focal point (§9.13). */}
          {!cake.cardVideo && cake.photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className={styles.photo}
              src={cake.photo.src}
              alt={cake.photo.alt}
              loading="lazy"
              style={{
                objectPosition: `${Math.round(cake.photo.focalX * 100)}% ${Math.round(cake.photo.focalY * 100)}%`,
              }}
            />
          )}
          {cake.cardVideo && (
            <div className={styles.frame} data-frame>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cake.cardVideo.still} alt="" loading="lazy" />
            </div>
          )}
        </div>
      </div>
      <h3 className={styles.name} data-title>
        <NextLink href={href} className={styles.nameLink}>
          {cake.name}
        </NextLink>
      </h3>
      <p className={styles.flavour}>{cake.flavour}</p>
      <div className={styles.bottom}>
        <p className={styles.tiers}>
          <span>{cake.tiers}</span>
          <span className="visually-hidden">, </span>
          <span>{cake.serves}</span>
        </p>
        <div className={styles.buy}>
          <p className={styles.from}>{cake.from}</p>
          <ButtonLink
            href={href}
            size="card"
            className={`${styles.view} hit-44`}
          >
            View<span className="visually-hidden"> {cake.name}</span>
          </ButtonLink>
        </div>
      </div>
    </article>
  );
}
