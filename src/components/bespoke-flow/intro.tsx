"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { isMotionReduced } from "@/motion/reduced-motion";
import { afterPageOpens, TILE_POP } from "./flow-motion";
import {
  INTRO_TILES,
  INTRO_TILES_PHONE,
  INTRO_TILES_TABLET,
  tileDelay,
} from "./steps";
import styles from "./flow.module.css";

/**
 * “Let's get started!” (1867:14445). As the page opens only the words and the button rise with it; the pictures then
 * pop in one after another, round the page: down the left side, then up the right side (Bohoka 2026-12-16). The
 * pictures are empty slots for now (grey, white frame, soft shadow) till Bohoka's photos come.
 */
export function Intro({ onStart }: { onStart: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tiles = [
      ...(box.current?.querySelectorAll<HTMLElement>("[data-intro-tile]") ??
        []),
    ];
    const show = () => {
      for (const t of tiles) t.dataset.shown = "";
    };
    if (isMotionReduced()) return show();
    const running: Animation[] = [];
    const stop = afterPageOpens(() => {
      tiles.forEach((t, i) => {
        const a = t.animate(TILE_POP.keyframes, {
          duration: TILE_POP.ms,
          delay: tileDelay(i),
          fill: "backwards",
        });
        running.push(a);
      });
      show();
    });
    return () => {
      stop();
      for (const a of running) a.cancel();
      show();
    };
  }, []);

  return (
    <section className={styles.intro} aria-labelledby="bx-intro-title">
      <div ref={box} className={styles.tiles} aria-hidden>
        {INTRO_TILES.map((t, i) => (
          <span
            key={i}
            data-intro-tile
            className={styles.tile}
            data-phone-off={INTRO_TILES_PHONE[i] ? undefined : ""}
            style={
              {
                "--side": t.side,
                "--across": t.across,
                "--down": t.down,
                "--size": t.size,
                "--tilt": `${t.tilt}deg`,
                // (the upright tablet's place: flow.module.css)
                "--tedge": INTRO_TILES_TABLET[i].edge,
                "--tacross": INTRO_TILES_TABLET[i].across,
                "--tout": INTRO_TILES_TABLET[i].out,
                "--tsize": INTRO_TILES_TABLET[i].size,
                "--ttilt": `${INTRO_TILES_TABLET[i].tilt}deg`,
                // (the phone's: four of the six)
                ...phoneTile(i),
              } as React.CSSProperties
            }
          >
            <span />
          </span>
        ))}
      </div>
      {/* Without the code the pictures simply show. */}
      <noscript>
        <style>{"[data-intro-tile]>span{opacity:1!important}"}</style>
      </noscript>
      <h1 id="bx-intro-title" className={styles.introTitle} tabIndex={-1}>
        <span>Let’s get</span> <span>started!</span>
      </h1>
      <p className={styles.introText}>
        we will go through all your ideas and the information I need, no worries
        if you’re not sure in something, we will figure it out{" "}
        <strong>step by step</strong>
      </p>
      <Button className={styles.start} onClick={onStart}>
        Start enquiry
      </Button>
    </section>
  );
}

/** A picture's place on the phone (flow.module.css), when it shows there. */
function phoneTile(i: number): Record<string, string | number> {
  const t = INTRO_TILES_PHONE[i];
  return t
    ? {
        "--pedge": t.edge,
        "--pacross": t.across,
        "--pout": t.out,
        "--psize": t.size,
        "--ptilt": `${t.tilt}deg`,
      }
    : {};
}
