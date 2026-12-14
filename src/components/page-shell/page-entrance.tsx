"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import {
  hasViewTransitions,
  notePath,
  noteRenderingPath,
  notePopState,
  playEntrance,
  startOnFirstFrame,
  takeNotes,
  wouldEnter,
} from "@/motion/page-entrance";
import { holdTitle } from "./provisional-title";

/**
 * The page entrance (page-entrance.ts; Bohoka 2026-12-13 / 12-14): keeps track of the page shown and the notes
 * (menu, Back), and decides as the new page commits whether it rises in. With view transitions it marks <html>
 * inside the transition's update (page-entrance.css plays it: the live page rises over the old screen's picture);
 * without, it plays the rise itself on the content under the header, before the new page's first paint.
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
    // Next.js scrolls the new page to its top in a layout effect that runs after this one: it must find the content
    // in its place, or it scrolls to where the pushed-down content is (the iPhone opened the page half-way down and
    // jumped back at the end, Bohoka's video 2026-12-14). So the rise starts just after this commit's effects.
    let cancelled = false;
    let stopRun = () => {};
    queueMicrotask(() => {
      if (cancelled) return;
      if (hasViewTransitions()) {
        // Still inside the view transition's update, after the old screen's picture was taken (page-entrance.css):
        // the new page is not pictured but shown live, under the old picture, which is cut away as it rises.
        const root = document.documentElement;
        root.dataset.entering = "";
        root.style.viewTransitionName = "none";
        const settle = () => {
          delete root.dataset.entering;
          root.style.viewTransitionName = "root";
        };
        const stopWaiting = startOnFirstFrame(settle);
        stopRun = () => {
          stopWaiting();
          settle();
        };
        return;
      }
      const content = document.querySelector<HTMLElement>(
        "[data-page-content]",
      );
      if (!content) return;
      stop.current();
      stop.current = playEntrance(content);
    });
    return () => {
      cancelled = true;
      stopRun();
    };
  }, [pathname]);

  useEffect(() => () => stop.current(), []);
  return null;
}
