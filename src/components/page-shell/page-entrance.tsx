"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import {
  hasViewTransitions,
  notePath,
  noteRenderingPath,
  notePopState,
  playEntrance,
  takeNotes,
  wouldEnter,
} from "@/motion/page-entrance";
import { holdTitle } from "./provisional-title";

/**
 * The page entrance (page-entrance.ts; Bohoka 2026-12-13 / 12-14): keeps track of the page shown and the notes
 * (menu, Back), which the entrance frame reads while the new page renders. Where the browser has no view
 * transitions, it plays the rise itself on the content under the header, before the new page's first paint.
 */
export function PageEntrance() {
  const pathname = usePathname();
  // Before the page's frame renders (PageShell puts this first): the frame reads it.
  noteRenderingPath(pathname);
  const stop = useRef<() => void>(() => {});

  useEffect(() => {
    // The old page stays on screen under the rising one: React hides the root's snapshot in a view transition unless
    // the root is named inline (react-dom: rootViewTransitionNameCanceled).
    const root = document.documentElement;
    root.style.viewTransitionName = "root";
    window.addEventListener("popstate", notePopState, true);
    return () => {
      root.style.viewTransitionName = "";
      window.removeEventListener("popstate", notePopState, true);
    };
  }, []);

  // The tab never reads empty while the new page's title is on its way.
  useLayoutEffect(() => holdTitle(), [pathname]);

  useLayoutEffect(() => {
    const run = wouldEnter(pathname);
    takeNotes();
    notePath(pathname);
    if (!run) return;
    if (hasViewTransitions()) {
      // Runs inside the view transition's update, after the old page was captured (page-entrance.css).
      const root = document.documentElement;
      root.dataset.entering = "";
      const off = window.setTimeout(() => delete root.dataset.entering, 1000);
      return () => {
        window.clearTimeout(off);
        delete root.dataset.entering;
      };
    }
    const content = document.querySelector<HTMLElement>("[data-page-content]");
    if (!content) return;
    stop.current();
    stop.current = playEntrance(content);
  }, [pathname]);

  useEffect(() => () => stop.current(), []);
  return null;
}
