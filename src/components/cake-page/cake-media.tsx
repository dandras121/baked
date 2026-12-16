"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Lightbox } from "@/components/gallery/lightbox";
import { SliderIndicator } from "@/components/ui/slider-indicator";
import { mediaLabel, type MediaItem } from "@/lib/cake-page";
import data from "@/motion/keyframes.json";
import { landCardOpen } from "@/motion/card-to-page";
import { isMotionReduced } from "@/motion/reduced-motion";
import styles from "./cake-page.module.css";

const CROSSFADE = data.surfaceMotion.media.crossfadeMs;
const EASE = data.surfaceMotion.easeInOut;

/**
 * The cake page's photos and videos (§5.1, UI-08, ANIM-22; desktop 1282:9599, phone 815:5879 / 1281:9621).
 * Desktop and tablet: one large picture, and under it ‹ the slider indicator › (stopping at the ends), as on Home's
 * cake row — no thumbnails (Bohoka 2026-12-10); a change cross-fades in 240 ms. Phone: a native swipe row with the slider indicator (ANIM-10) and the hint. A video
 * plays muted and looping while it is the active item, a tap unmutes it and a second tap mutes it again; moving
 * on stops it; only one plays. Reduced motion: nothing autoplays — the cover shows a play button. One photo and no
 * video: no arrows, dashes or hint. No photo yet: the placeholder.
 */
export function CakeMedia({
  items,
  name,
}: {
  items: MediaItem[];
  name: string;
}) {
  const [active, setActive] = useState(0);
  const [shown, setShown] = useState(0);
  const [unmuted, setUnmuted] = useState(false);
  const [started, setStarted] = useState<number | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const several = items.length > 1;
  // The big view (Bohoka 2026-12-16): a photo is a button that opens it in the middle of the screen — the gallery's
  // lightbox, without its caption. Only photos: a video plays in place.
  const photos = items.flatMap((item, i) =>
    item.kind === "photo" ? [{ item, i }] : [],
  );
  const [big, setBig] = useState<{
    at: number;
    closing: boolean;
    /** Opened with Enter or Space: the focus ring shows when the photo gets the focus back. */
    keys: boolean;
  } | null>(null);
  /** The picture on the page that the big view grows from and shrinks back into: the one showing now. */
  const frameOf = (i: number) => {
    const s = stage.current;
    const onStage = s && getComputedStyle(s).display !== "none";
    return (
      onStage ? s.querySelector(`[data-item="${i}"]`) : row.current?.children[i]
    ) as HTMLElement | null;
  };

  const go = (i: number) => {
    if (i < 0 || i >= items.length || i === active) return;
    setActive(i);
    setUnmuted(false);
    setStarted(null);
    // Phone: the row scrolls to the item (the swipe itself is native).
    const r = row.current;
    if (r && getComputedStyle(r).display !== "none")
      r.children[i]?.scrollIntoView({
        behavior: isMotionReduced() ? "auto" : "smooth",
        inline: "start",
        block: "nearest",
      });
  };

  // Opened from a cake card: the card's picture lands here, as the main picture (card-to-page.ts, Bohoka 2026-12-11
  // and 12-14).
  useLayoutEffect(() => {
    const s = stage.current;
    const onStage = s && getComputedStyle(s).display !== "none";
    return landCardOpen(
      (onStage
        ? s.firstElementChild
        : row.current?.firstElementChild) as HTMLElement | null,
    );
  }, []);

  // ANIM-22: the new main item cross-fades over the old one in 240 ms.
  useLayoutEffect(() => {
    const el = stage.current?.querySelector<HTMLElement>(
      `[data-item="${active}"]`,
    );
    if (!el || shown === active) return;
    setShown(active);
    // Stepped on in the big view: this picture stays away under the veil (lightbox.tsx), so no fade shows it.
    if (isMotionReduced() || big) return;
    el.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: CROSSFADE,
      easing: EASE,
    });
    // `shown` follows `active`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Phone: a native swipe moves the active item with it.
  useEffect(() => {
    const r = row.current;
    if (!r) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const i = Math.round(r.scrollLeft / r.clientWidth);
        setActive((a) => (a === i ? a : i));
      });
    };
    r.addEventListener("scroll", onScroll, { passive: true });
    // A swipe made while the page was still loading counts too.
    if (r.scrollLeft > 0) onScroll();
    return () => {
      cancelAnimationFrame(frame);
      r.removeEventListener("scroll", onScroll);
    };
  }, []);

  // `landing`: where a card's picture lands when the whole page loads (layout.tsx PAGE_REVEAL; landCardOpen above).
  const view = (item: MediaItem | undefined, i: number, landing = false) => {
    if (!item)
      return (
        <div
          className={styles.placeholder}
          aria-hidden
          data-card-landing={landing ? "" : undefined}
        />
      );
    if (item.kind === "photo")
      return (
        <button
          type="button"
          className={styles.open}
          // A touch of growth under a cursor, about 2 % (Bohoka 2026-12-16: „icipici növekedős hoverrel”).
          data-pressable="picture"
          aria-haspopup="dialog"
          aria-label={`${item.alt} — open large`}
          onClick={(e) =>
            setBig({
              at: photos.findIndex((p) => p.i === i),
              closing: false,
              keys: e.detail === 0,
            })
          }
          // Back from the big view opened by a click or a tap: the focus returns without its ring (Bohoka
          // 2026-12-16: „mikor bezárom egy lila keret lesz rajta … ne legyen”); the next Tab shows it again.
          onBlur={(e) => delete e.currentTarget.dataset.quiet}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.src}
            alt={item.alt}
            className={styles.photo}
            style={{
              objectPosition: `${item.focalX * 100}% ${item.focalY * 100}%`,
            }}
            loading={i === 0 ? "eager" : "lazy"}
          />
        </button>
      );
    return (
      <MediaVideo
        item={item}
        active={i === active}
        unmuted={i === active && unmuted}
        started={started === i}
        onTap={() => {
          if (isMotionReduced() && started !== i) setStarted(i);
          else setUnmuted((u) => !u);
        }}
      />
    );
  };

  return (
    <div
      className={styles.media}
      role="region"
      aria-label={`Photos and videos of ${name}`}
    >
      {/* Desktop and tablet: one main item. */}
      <div className={styles.stage} ref={stage}>
        {items.length === 0
          ? view(undefined, 0, true)
          : items.map((item, i) => (
              <div
                key={i}
                className={styles.item}
                data-item={i}
                data-picture-frame
                data-card-landing={i === 0 ? "" : undefined}
                hidden={i !== active}
                aria-hidden={i !== active || undefined}
              >
                {view(item, i)}
              </div>
            ))}
      </div>
      {/* Desktop and tablet: ‹ the dashes › under the picture, as on Home's cake row (Bohoka 2026-12-10). */}
      {several && (
        <div className={styles.controls}>
          <button
            type="button"
            className={`${styles.step} hit-44 slider-arrow`}
            aria-label="Previous photo or video"
            disabled={active === 0}
            data-pressable
            onClick={() => go(active - 1)}
          >
            <StepChevron flip />
          </button>
          <div className={styles.indicator}>
            <SliderIndicator
              count={items.length}
              active={active}
              onSelect={go}
              label={(i) => mediaLabel(items, i)}
            />
          </div>
          <button
            type="button"
            className={`${styles.step} hit-44 slider-arrow`}
            aria-label="Next photo or video"
            disabled={active === items.length - 1}
            data-pressable
            onClick={() => go(active + 1)}
          >
            <StepChevron />
          </button>
        </div>
      )}
      {/* Phone: a swipe row. */}
      <div
        className={styles.row}
        ref={row}
        data-row
        role="group"
        aria-label="Swipe through the photos and videos"
        tabIndex={0}
      >
        {items.length === 0 ? (
          // No photo yet: the placeholder in the drawn 384 × 471 shape (bare, it had no height on the phone).
          <div className={styles.slide} data-slide data-card-landing>
            {view(undefined, 0)}
          </div>
        ) : (
          items.map((item, i) => (
            <div
              key={i}
              className={styles.slide}
              data-slide
              data-picture-frame
              data-card-landing={i === 0 ? "" : undefined}
              inert={i !== active}
            >
              {view(item, i)}
            </div>
          ))
        )}
      </div>
      {several && (
        <div className={styles.dashes}>
          <SliderIndicator
            count={items.length}
            active={active}
            onSelect={go}
            label={(i) => mediaLabel(items, i)}
          />
          <p className={styles.hint}>
            Swipe left or right for more photos and videos
          </p>
        </div>
      )}
      {big && photos.length > 0 && (
        <Lightbox
          cake={{ name }}
          tiles={photos.map(({ item, i }) => ({
            id: i,
            caption: name,
            alt: item.alt,
            src: item.src,
            occasion: null,
            focus: `${item.focalX * 100}% ${item.focalY * 100}%`,
          }))}
          index={big.at}
          origin={() => frameOf(photos[big.at].i)}
          onIndex={(at) => {
            // The page follows, so the big view closes back into the photo it shows.
            setBig((b) => b && { ...b, at });
            setActive(photos[at].i);
          }}
          requestClose={() => setBig((b) => b && { ...b, closing: true })}
          closing={big.closing}
          onClosed={() => {
            const { at, keys } = big;
            setBig(null);
            const button = frameOf(photos[at].i)?.querySelector<HTMLElement>(
              "button",
            );
            if (!button) return;
            if (!keys) button.dataset.quiet = "";
            button.focus({ preventScroll: true });
          }}
        />
      )}
    </div>
  );
}

/** The ‹ › of the step buttons: the Home cake row's chevron. */
function StepChevron({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 9.39 16.78"
      className={styles.stepChevron}
      style={flip ? { transform: "scaleX(-1)" } : undefined}
      aria-hidden
    >
      <path
        d="M1 1L8.39 8.39L1 15.78"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** One video (UI-08): muted autoplay and loop while active; a tap toggles the sound; reduced motion: a play button. */
function MediaVideo({
  item,
  active,
  unmuted,
  started,
  onTap,
}: {
  item: Extract<MediaItem, { kind: "video" }>;
  active: boolean;
  unmuted: boolean;
  started: boolean;
  onTap: () => void;
}) {
  const el = useRef<HTMLVideoElement>(null);
  // Read after hydration: the server cannot know it, and the first render must match the server's.
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReduced(isMotionReduced());
  }, []);
  useEffect(() => {
    const v = el.current;
    if (!v) return;
    const visible = v.offsetParent !== null;
    // The setting itself, not the state: the state is still false on the first run after hydration.
    if (active && visible && (!isMotionReduced() || started))
      void v.play().catch(() => {});
    else {
      v.pause();
      if (!active) v.currentTime = 0;
    }
  }, [active, reduced, started]);
  return (
    <button
      type="button"
      className={styles.videoButton}
      aria-label={
        reduced && !started
          ? `Play: ${item.alt}`
          : unmuted
            ? `Mute: ${item.alt}`
            : `Unmute: ${item.alt}`
      }
      onClick={onTap}
    >
      <video
        ref={el}
        className={styles.photo}
        src={item.src}
        poster={item.poster ?? undefined}
        muted={!unmuted}
        loop
        playsInline
        // Nothing is fetched until the video is the one shown (it has a poster meanwhile): pages load faster.
        preload={active ? "auto" : "none"}
        aria-hidden
        tabIndex={-1}
      />
      {reduced && !started && (
        <span className={`${styles.play} ${styles.playBig}`} aria-hidden />
      )}
    </button>
  );
}
