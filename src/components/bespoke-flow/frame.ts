import { useSyncExternalStore } from "react";

/**
 * The drawing the flow is laid out on: a tablet held upright gets its own (Bohoka 2026-12-17, 834 × 1194, Figma
 * 1904:15226 …), every other screen from 768 px the desktop one (1280 × 764). The same query as the CSS modules'.
 */
export const TABLET_QUERY =
  "(min-width: 768px) and (max-width: 1119.98px) and (orientation: portrait)";

/** The drawing's width in design pixels, for the code that measures in them. */
export function frameWidth() {
  return typeof window !== "undefined" &&
    window.matchMedia(TABLET_QUERY).matches
    ? 834
    : 1280;
}

const subscribe = (cb: () => void) => {
  const mql = window.matchMedia(TABLET_QUERY);
  mql.addEventListener("change", cb);
  return () => mql.removeEventListener("change", cb);
};

/** True while the upright tablet's drawing is in use (it follows a turn of the screen). */
export function useTablet() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(TABLET_QUERY).matches,
    () => false,
  );
}
