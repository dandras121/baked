"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { withoutFooter } from "@/lib/checkout";

/**
 * The footer's place in the page shell: the footer, but none on the order's steps 2–4 (Bohoka 2026-12-15;
 * lib/checkout.ts withoutFooter). The rest of the shell stays as it is (the header, the cookie bar).
 */
export function FooterSlot({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  if (withoutFooter(pathname)) return null;
  return (
    <footer className={className} data-site-footer>
      {children}
    </footer>
  );
}
