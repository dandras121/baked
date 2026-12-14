"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { cardHolding, openCard, warmCakePage } from "./card-to-page";
import { installInteractions } from "./interactions";
import { trackInputType } from "./input-type";
import { pageLink, setPageRouter } from "./page-change";
import { holdEntrance } from "./page-entrance";

/**
 * A plain click on a link to another page (capture, before the router's own): a cake card opens its page out of
 * itself (card-to-page.ts); any other page change that opens with the entrance is held till the old page's copy is on
 * screen (page-entrance.ts, page-change.ts). Anything else goes to the router as usual.
 */
function onPageLink(e: MouseEvent) {
  const link = pageLink(e);
  if (!link) return;
  if (cardHolding()) {
    e.preventDefault(); // the cake page is on its way under the white
    return;
  }
  if (openCard(e, link)) return;
  holdEntrance(e, link);
}

/** Mounted once in the root layout: every [data-pressable] and [data-writable] on the page reacts (ANIM-05, ANIM-07). */
export function MotionRoot() {
  const router = useRouter();
  useEffect(() => {
    setPageRouter(router);
    return () => setPageRouter(null);
  }, [router]);
  useEffect(() => {
    trackInputType(document);
    const uninstall = installInteractions(document);
    // Page changes from links: held till what covers the old page is on screen (onPageLink).
    document.addEventListener("click", onPageLink, true);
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
      document.removeEventListener("click", onPageLink, true);
      document.removeEventListener("pointerover", warmCakePage, early);
      document.removeEventListener("pointerdown", warmCakePage, early);
      document.removeEventListener("animationend", afterMascot);
      if (canIdle) cancelIdleCallback(idle);
      else clearTimeout(idle);
    };
  }, []);
  return null;
}
