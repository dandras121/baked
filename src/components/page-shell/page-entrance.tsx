"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import { cardOpens } from "@/motion/card-to-page";
import {
  entranceRuns,
  notePopState,
  playEntrance,
  takeNotes,
} from "@/motion/page-entrance";
import { isMotionReduced } from "@/motion/reduced-motion";

/**
 * The page entrance (page-entrance.ts; Bohoka 2026-12-13): on a page change the content under the header rises in
 * from the bottom and bounces off the header. Runs before the new page's first paint, so it never shows in place
 * first.
 */
export function PageEntrance() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);
  const stop = useRef<() => void>(() => {});

  useEffect(() => {
    window.addEventListener("popstate", notePopState, true);
    return () => window.removeEventListener("popstate", notePopState, true);
  }, []);

  useLayoutEffect(() => {
    const from = last.current;
    last.current = pathname;
    const notes = takeNotes();
    if (
      !entranceRuns({
        from,
        to: pathname,
        reduced: isMotionReduced(),
        handled: notes.skipped || cardOpens(pathname),
        // React renders a page reached by Back synchronously inside the popstate event, sometimes before any
        // listener of ours has run: then the event itself tells.
        history: notes.history || window.event?.type === "popstate",
      })
    )
      return;
    const content = document.querySelector<HTMLElement>("[data-page-content]");
    if (!content) return;
    stop.current();
    stop.current = playEntrance(content);
  }, [pathname]);

  useEffect(() => () => stop.current(), []);
  return null;
}
