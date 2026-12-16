"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { ButtonLink } from "@/components/ui/button";
import { SliderIndicator } from "@/components/ui/slider-indicator";
import { stepPhoto, type GalleryTile } from "@/lib/gallery";
import { copyOf } from "@/motion/copy";
import data from "@/motion/keyframes.json";
import { isMotionReduced } from "@/motion/reduced-motion";
import { coverStart, readTile, tileStart } from "@/motion/zoom-from-tile";
import styles from "./lightbox.module.css";
import { LinkArrow } from "@/components/ui/link-arrow";

const L = data.surfaceMotion.lightbox;
const EASE_OUT = data.surfaceMotion.easeOut;
const EASE_IN = data.surfaceMotion.easeIn;
const SWIPE_PX = 40;
// The way in (Bohoka 2026-12-11, as the cake card's was then): 450 ms on the bottom sheet's curve (--ease-sheet),
// leaving at once and settling softly. The cake card's own motion is longer since 2026-12-14 (card-to-page.ts).
const OPEN_MS = 450;
const EASE_OPEN = "cubic-bezier(0.32, 0.72, 0, 1)";

type LightboxProps = {
  tiles: GalleryTile[];
  index: number;
  /** The tile's photo box to grow from (null: open with a fade, e.g. from a shared link). */
  origin: () => HTMLElement | null;
  onIndex: (index: number) => void;
  /** The close has finished (after its animation): the parent removes the lightbox and focuses the tile. */
  onClosed: () => void;
  /** The lightbox asks to close (× or Esc); the parent decides how (Back, or replacing the address). */
  requestClose: () => void;
  /** Set by the parent when the close should now run (after Back, or after requestClose). */
  closing: boolean;
  /**
   * The cake page's photos (Bohoka 2026-12-16: „lehessen őket megnyitni nagyban a képernyő közepén”): the same
   * lightbox without the caption bar and its button; the cake's name is its (hidden) title, and ‹ › step photos.
   */
  cake?: { name: string };
};

const onScreen = (r: DOMRect) =>
  r.bottom > 0 && r.top < window.innerHeight && r.width > 0;

/**
 * The gallery lightbox (§4.8, ANIM-14; desktop 1633:12049, phone 1637:11792): a modal dialog over an ink scrim with
 * the photo, its caption and occasion, “I’d like one like this →”, ‹ › (arrow keys too; phone: swipe, and the ‹ ›
 * beside “Swipe for the next cake”), the slider indicator and ×. Focus stays inside; Esc and × close.
 * Open: the tile turns into the photo (450 ms, from the tile's own crop and corners), the scrim fades in (240 ms), the
 * controls come in at 200–320 ms. Close: back into the tile, the same way (280 ms; a fade when the tile is off screen). Next: 24 px slide and fade (280 ms).
 */
export function Lightbox({
  tiles,
  index,
  origin,
  onIndex,
  onClosed,
  requestClose,
  closing,
  cake,
}: LightboxProps) {
  const thing = cake ? "photo" : "cake";
  const dialog = useRef<HTMLDialogElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const shown = useRef(index);
  const tile = tiles[index];
  const total = tiles.length;
  const prev = stepPhoto(index, -1, total);
  const next = stepPhoto(index, 1, total);

  // The picture on the page that is open here stays away, under the veil, until its photo has gone back into it
  // (Bohoka 2026-12-16: „a háttérben … ne jelenjen meg megint a kép”); stepping on swaps which one is away.
  const away = useRef<HTMLElement | null>(null);
  const stepAside = (el: HTMLElement | null) => {
    if (away.current === el) return;
    if (away.current) away.current.style.opacity = "";
    away.current = el;
    if (el) el.style.opacity = "0";
  };

  const controls = () => [
    ...(dialog.current?.querySelectorAll<HTMLElement>("[data-control]") ?? []),
  ];

  // Open: show the dialog and turn the tile into the photo (zoom-from-tile.ts). Everything waits, at its first
  // frame, until the open dialog has been drawn twice: its blurred first frame can be slow (WebKit) and would
  // otherwise swallow the start of the motion.
  useLayoutEffect(() => {
    const d = dialog.current!;
    if (!d.open) d.showModal();
    const frame = origin();
    stepAside(frame);
    if (isMotionReduced()) return;
    const p = photo.current!;
    const runs: Animation[] = [
      scrim.current!.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: L.scrimMs,
        easing: "linear",
      }),
    ];
    const from = frame?.getBoundingClientRect();
    if (frame && from && onScreen(from)) {
      const t = readTile(frame);
      const to = p.getBoundingClientRect();
      const start = cake
        ? coverStart(t.box, to, to.width, t.focus, t.radii)
        : tileStart(t.box, to, to.width, t.natural, t.focus, t.radii);
      const zoom = p.animate(
        [
          { ...start, transformOrigin: "0 0" },
          {
            transform: "none",
            clipPath: `inset(0px 0px 0px 0px round ${getComputedStyle(p).borderTopLeftRadius})`,
            transformOrigin: "0 0",
          },
        ],
        { duration: OPEN_MS, easing: EASE_OPEN },
      );
      runs.push(zoom);
    } else
      runs.push(
        p.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: L.openMs,
          easing: EASE_OUT,
        }),
      );
    const [start, end] = L.controlsIn;
    for (const el of controls())
      runs.push(
        el.animate([{ opacity: 0 }, { opacity: 1 }], {
          delay: start,
          duration: end - start,
          easing: EASE_OUT,
          fill: "backwards",
        }),
      );
    for (const a of runs) a.pause();
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => runs.forEach((a) => a.play()));
    });
    return () => cancelAnimationFrame(raf);
    // Only on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Leaving the gallery with the lightbox open (I’d like one like this →, Back, a header link): the router keeps the
  // page hidden, so close the dialog now — an open modal dialog would keep the next page from scrolling and clicking.
  // Back on the gallery it opens again where it was.
  useLayoutEffect(() => {
    const d = dialog.current;
    return () => {
      if (d?.open) d.close();
      stepAside(null);
    };
  }, []);

  // Close: back into the tile, then hand back.
  useEffect(() => {
    if (!closing) return;
    const d = dialog.current!;
    const done = () => {
      d.close();
      stepAside(null);
      onClosed();
    };
    if (isMotionReduced()) return done();
    const p = photo.current!;
    // Finish any open or next motion first, so the photo is measured in its place.
    for (const a of p.getAnimations()) a.finish();
    const frame = origin();
    stepAside(frame);
    const to = frame?.getBoundingClientRect();
    for (const el of controls())
      el.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 100,
        fill: "forwards",
      });
    scrim.current!.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: L.closeMs,
      easing: "linear",
      fill: "forwards",
    });
    let a: Animation;
    if (frame && to && onScreen(to)) {
      // Back into the tile: the open in reverse, ending as exactly the part the tile shows.
      const t = readTile(frame);
      const at = p.getBoundingClientRect();
      const end = cake
        ? coverStart(t.box, at, at.width, t.focus, t.radii)
        : tileStart(t.box, at, at.width, t.natural, t.focus, t.radii);
      a = p.animate(
        [
          {
            transform: "none",
            clipPath: `inset(0px 0px 0px 0px round ${getComputedStyle(p).borderTopLeftRadius})`,
            transformOrigin: "0 0",
          },
          { ...end, transformOrigin: "0 0" },
        ],
        { duration: L.closeMs, easing: EASE_IN, fill: "forwards" },
      );
    } else
      a = p.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: L.closeMs,
        easing: EASE_IN,
        fill: "forwards",
      });
    a.finished.then(done, done);
    // Runs once, when the close starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  // Next / previous: the old photo slides 24 px the way of the move and fades; the new one comes in from 24 px.
  useLayoutEffect(() => {
    const was = shown.current;
    shown.current = index;
    if (was === index) return;
    if (!closing) stepAside(origin());
    if (isMotionReduced()) return;
    const dir = index > was ? 1 : -1;
    photo.current!.animate(
      [
        { transform: `translateX(${dir * L.slidePx}px)`, opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: L.nextMs, easing: EASE_OUT },
    );
    // Only when the photo changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const go = useCallback(
    (to: number | null, from?: DOMRect) => {
      if (to === null || closing) return;
      // The leaving photo: a copy that slides out over the new one.
      const p = photo.current;
      if (p && stage.current && !isMotionReduced()) {
        const ghost = copyOf(p);
        const r = from ?? p.getBoundingClientRect();
        const s = stage.current.getBoundingClientRect();
        ghost.removeAttribute("id");
        ghost.setAttribute("aria-hidden", "true");
        ghost.style.cssText = `position:absolute;left:${r.left - s.left}px;top:${r.top - s.top}px;width:${r.width}px;height:${r.height}px;margin:0;pointer-events:none`;
        stage.current.appendChild(ghost);
        const dir = to > index ? -1 : 1;
        ghost
          .animate(
            [
              { transform: getComputedStyle(p).transform, opacity: 1 },
              { transform: `translateX(${dir * L.slidePx}px)`, opacity: 0 },
            ],
            { duration: L.nextMs, easing: EASE_OUT, fill: "forwards" },
          )
          .finished.finally(() => ghost.remove());
      }
      onIndex(to);
    },
    [closing, index, onIndex],
  );

  // Swipe (touch): the photo follows the finger; past 40 px it moves on, otherwise it springs back.
  const drag = useRef<{ x: number; id: number } | null>(null);
  const pointer = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse") return;
      drag.current = { x: e.clientX, id: e.pointerId };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!drag.current || drag.current.id !== e.pointerId) return;
      const dx = e.clientX - drag.current.x;
      photo.current!.style.transform = `translateX(${dx}px)`;
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (!drag.current) return;
      const dx = e.clientX - drag.current.x;
      drag.current = null;
      const p = photo.current!;
      const target =
        Math.abs(dx) > SWIPE_PX
          ? stepPhoto(index, dx < 0 ? 1 : -1, total)
          : null;
      if (target !== null) {
        const r = p.getBoundingClientRect();
        p.style.transform = "";
        go(target, r);
      } else {
        const now = p.style.transform;
        p.style.transform = "";
        if (now && !isMotionReduced())
          p.animate([{ transform: now }, { transform: "none" }], {
            duration: 200,
            easing: EASE_OUT,
          });
      }
    },
  };

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      data-variant={cake ? "cake" : undefined}
      aria-labelledby="lightbox-caption"
      aria-describedby="lightbox-position"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(next);
        else if (e.key === "ArrowLeft") go(prev);
        else return;
        e.preventDefault();
      }}
    >
      <div ref={scrim} className={styles.scrim} aria-hidden />
      <div ref={stage} className={styles.stage}>
        <button
          type="button"
          className={styles.close}
          aria-label="Close"
          onClick={requestClose}
          data-control
          data-pressable
        >
          <svg viewBox="0 0 18 18" aria-hidden>
            <path d="M3 3 15 15M15 3 3 15" />
          </svg>
        </button>
        <div className={styles.card}>
          <div ref={photo} className={styles.photo} {...pointer}>
            {tile.src && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={tile.id}
                src={tile.src}
                alt={tile.alt}
                style={cake ? { objectPosition: tile.focus } : undefined}
              />
            )}
          </div>
          <button
            type="button"
            className={`${styles.arrow} ${styles.prev} slider-arrow`}
            aria-label={`Previous ${thing}`}
            disabled={prev === null}
            onClick={() => go(prev)}
            data-control
            data-pressable
          >
            <svg viewBox="0 0 20 20" aria-hidden>
              <path d="M12.5 4 6.5 10l6 6" />
            </svg>
          </button>
          <button
            type="button"
            className={`${styles.arrow} ${styles.next} slider-arrow`}
            aria-label={`Next ${thing}`}
            disabled={next === null}
            onClick={() => go(next)}
            data-control
            data-pressable
          >
            <svg viewBox="0 0 20 20" aria-hidden>
              <path d="M7.5 4l6 6-6 6" />
            </svg>
          </button>
          <div className={styles.under} data-control>
            <SliderIndicator
              count={total}
              active={index}
              onSelect={(i) => go(i)}
              label={(i, n) => `Photo ${i + 1} of ${n}`}
              surface="light"
            />
            <p
              id="lightbox-position"
              className="visually-hidden"
              aria-live="polite"
            >
              Photo {index + 1} of {total}
            </p>
            <div className={styles.hint}>
              <button
                type="button"
                className={`${styles.hintArrow} slider-arrow`}
                aria-label={`Previous ${thing}`}
                disabled={prev === null}
                onClick={() => go(prev)}
              >
                <svg viewBox="0 0 14 14" aria-hidden>
                  <path d="M8.5 3 4.5 7l4 4" />
                </svg>
              </button>
              <span>Swipe for the next {thing}</span>
              <button
                type="button"
                className={`${styles.hintArrow} slider-arrow`}
                aria-label={`Next ${thing}`}
                disabled={next === null}
                onClick={() => go(next)}
              >
                <svg viewBox="0 0 14 14" aria-hidden>
                  <path d="M5.5 3l4 4-4 4" />
                </svg>
              </button>
            </div>
          </div>
          {cake ? (
            <h2 id="lightbox-caption" className="visually-hidden">
              {cake.name}
            </h2>
          ) : (
            <div className={styles.captionBar} data-control>
              <div className={styles.text}>
                <h2 id="lightbox-caption" className={styles.caption}>
                  {tile.caption}
                </h2>
                {tile.occasion && (
                  <p className={styles.occasion}>{tile.occasion}</p>
                )}
              </div>
              <ButtonLink
                href={`/bespoke?inspired=${tile.id}`}
                className={styles.inspired}
              >
                I’d like one like this
                <LinkArrow />
              </ButtonLink>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
