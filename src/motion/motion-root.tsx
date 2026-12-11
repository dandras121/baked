"use client";

import { useEffect } from "react";
import { rememberCardOpen } from "./card-to-page";
import { installInteractions } from "./interactions";
import { trackInputType } from "./input-type";

/** Mounted once in the root layout: every [data-pressable] and [data-writable] on the page reacts (ANIM-05, ANIM-07). */
export function MotionRoot() {
  useEffect(() => {
    trackInputType(document);
    const uninstall = installInteractions(document);
    // The cake page opens out of the card that was clicked (card-to-page.ts).
    document.addEventListener("click", rememberCardOpen, true);
    return () => {
      uninstall();
      document.removeEventListener("click", rememberCardOpen, true);
    };
  }, []);
  return null;
}
