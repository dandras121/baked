import type { ReactNode } from "react";
import { FooterSlot } from "./footer-slot";
import { PageEntrance } from "./page-entrance";
import styles from "./page-shell.module.css";

type PageShellProps = {
  /** The header bar (phase 1). Sticky on every breakpoint (RESPONSIVE §1). */
  header?: ReactNode;
  /** The footer (phase 1); none on the order's steps 2–4 (footer-slot.tsx). */
  footer?: ReactNode;
  children: ReactNode;
};

/**
 * The frame of every public page: header slot, main content, footer slot.
 * The content part (.shell) is the size container that the design unit --u is measured against
 * (responsive.css). The header sits outside it: a size container is also the containing block of
 * fixed elements, and the mobile menu overlay must be fixed to the screen. The header measures its
 * own --u (site-header.module.css).
 */
export function PageShell({ header, footer, children }: PageShellProps) {
  return (
    <div className={styles.page}>
      {/* First stop for the keyboard (§10.13): jumps past the header to the page content. */}
      <a href="#main" className={styles.skip} data-skip-link>
        Skip to content
      </a>
      <header className={styles.header} data-site-header>
        {header}
      </header>
      <div className={`shell ${styles.shell}`} data-page-content>
        <main id="main" tabIndex={-1} className={styles.main}>
          {children}
        </main>
        <FooterSlot className={styles.footer}>{footer}</FooterSlot>
      </div>
      {/* The page entrance: keeps the old page on screen while the new one rises over it (page-entrance.tsx). Last,
          so the skip link stays the first link (the copy's stacking is set in page-entrance.css). */}
      <PageEntrance />
    </div>
  );
}

/** Content that stays at most 1280 px wide and centred; its background box can still run edge to edge. */
export function PageWidth({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`${styles.pageWidth} ${className}`}>{children}</div>;
}
