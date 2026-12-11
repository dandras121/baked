"use client";

import { useEffect } from "react";
import { rememberCardOpen, warmCakePage } from "./card-to-page";
import { installInteractions } from "./interactions";
import { trackInputType } from "./input-type";

/** Mounted once in the root layout: every [data-pressable] and [data-writable] on the page reacts (ANIM-05, ANIM-07). */
export function MotionRoot() {
  useEffect(() => {
    trackInputType(document);
    const uninstall = installInteractions(document);
    // The cake page opens out of the card that was clicked (card-to-page.ts).
    document.addEventListener("click", rememberCardOpen, true);
    // …and has its code ready before that: once the page is idle, or when a cursor or finger reaches a card.
    const early = { capture: true, passive: true } as const;
    document.addEventListener("pointerover", warmCakePage, early);
    document.addEventListener("pointerdown", warmCakePage, early);
    const canIdle = "requestIdleCallback" in window; // not in every Safari
    const idle = canIdle
      ? requestIdleCallback(() => warmCakePage(), { timeout: 3000 })
      : window.setTimeout(() => warmCakePage(), 1500);
    return () => {
      uninstall();
      document.removeEventListener("click", rememberCardOpen, true);
      document.removeEventListener("pointerover", warmCakePage, early);
      document.removeEventListener("pointerdown", warmCakePage, early);
      if (canIdle) cancelIdleCallback(idle);
      else clearTimeout(idle);
    };
  }, []);
  return null;
}
