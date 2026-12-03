"use client";

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import styles from "./order.module.css";

/**
 * Print the order (§9.17): the browser's print with one A4 page made for the kitchen. The sheet lives straight under
 * <body>, so the print stylesheet can leave everything else out (the admin around it, every button).
 */
export function PrintOrder({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  // The page exists only in the browser: no sheet on the server render.
  const inBrowser = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  return (
    <>
      <Button
        variant="outline"
        className={className}
        onClick={() => window.print()}
      >
        Print the order
      </Button>
      {inBrowser &&
        createPortal(
          <div className={styles.printSheet} data-print-sheet>
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}
