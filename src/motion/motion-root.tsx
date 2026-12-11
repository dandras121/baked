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
    let idle = 0;
    const schedule = () => {
      idle = canIdle
        ? requestIdleCallback(() => warmCakePage(), { timeout: 3000 })
        : window.setTimeout(() => warmCakePage(), 1500);
    };
    // Not while the header mascot is still to slide in (ANIM-04): its code would load in the middle of it.
    const html = document.documentElement;
    const afterMascot = (e: AnimationEvent) => {
      if (!e.animationName.startsWith("bbl-mascot-in")) return;
      document.removeEventListener("animationend", afterMascot);
      schedule();
    };
    const sliding =
      html.classList.contains("mascot-intro") &&
      !!document.querySelector(".logo-mark")?.getAnimations().length; // none with reduced motion
    if (sliding) document.addEventListener("animationend", afterMascot);
    else schedule();
    return () => {
      uninstall();
      document.removeEventListener("click", rememberCardOpen, true);
      document.removeEventListener("pointerover", warmCakePage, early);
      document.removeEventListener("pointerdown", warmCakePage, early);
      document.removeEventListener("animationend", afterMascot);
      if (canIdle) cancelIdleCallback(idle);
      else clearTimeout(idle);
    };
  }, []);
  return null;
}
