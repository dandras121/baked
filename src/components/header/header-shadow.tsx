"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { PAGE_SETTLED } from "@/motion/page-entrance";

/**
 * ANIM-24: the sticky header shows a faint shadow once the page is scrolled past 0, and loses it at
 * the top. Only the crossing changes anything; the header's size and colour never change. Over a page change held
 * at its click (html[data-page-held], page-entrance.ts) it keeps its look till the new page sets off: the page goes
 * to its top under the old page's copy, and the shadow went as the old page still showed (Bohoka 2026-12-14).
 */
export function HeaderShadow({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let scrolled: boolean | null = null;
    const update = () => {
      if (document.documentElement.hasAttribute("data-page-held")) return;
      const now = window.scrollY > 0;
      if (now === scrolled) return;
      scrolled = now;
      if (now) el.setAttribute("data-scrolled", "");
      else el.removeAttribute("data-scrolled");
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener(PAGE_SETTLED, update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener(PAGE_SETTLED, update);
    };
  }, []);
  return (
    <div ref={root} className={className} data-testid="site-header">
      {children}
    </div>
  );
}
