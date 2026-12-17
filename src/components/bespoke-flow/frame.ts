import { useSyncExternalStore } from "react";

/**
 * The drawing the flow is laid out on: a tablet held upright gets its own (Bohoka 2026-12-17, 834 × 1194, Figma
 * 1904:15226 …), every other screen from 768 px the desktop one (1280 × 764). The same query as the CSS modules'.
 */
export const TABLET_QUERY =
  "(min-width: 768px) and (max-width: 1119.98px) and (orientation: portrait)";

/**
 * The phone's drawing (Bohoka 2026-12-17, 402 wide, Figma 1911:14767 …): every screen under 768 px, and a short one
 * under 1120 (a phone on its side) — all the desktop and tablet drawings leave. The same query as the CSS modules'.
 */
export const PHONE_QUERY =
  "(max-width: 767.98px), (max-width: 1119.98px) and (max-height: 599.98px)";

const matches = (q: string) =>
  typeof window !== "undefined" && window.matchMedia(q).matches;

/** The drawing's width in design pixels, for the code that measures in them. */
export function frameWidth() {
  return matches(PHONE_QUERY) ? 402 : matches(TABLET_QUERY) ? 834 : 1280;
}

const subscribe = (q: string) => (cb: () => void) => {
  const mql = window.matchMedia(q);
  mql.addEventListener("change", cb);
  return () => mql.removeEventListener("change", cb);
};
const onTablet = subscribe(TABLET_QUERY);
const onPhone = subscribe(PHONE_QUERY);

/** True while the upright tablet's drawing is in use (it follows a turn of the screen). */
export function useTablet() {
  return useSyncExternalStore(
    onTablet,
    () => matches(TABLET_QUERY),
    () => false,
  );
}

/** True while the phone's drawing is in use. */
export function usePhone() {
  return useSyncExternalStore(
    onPhone,
    () => matches(PHONE_QUERY),
    () => false,
  );
}

/** The flow's popups: the site's own floating sheet on a phone (as every phone popup on the site, Bohoka 2026-12-17),
 * the flow's popup card on the tablet and the desktop. */
export function usePopupKind(): "sheet" | "dialog" {
  return usePhone() ? "sheet" : "dialog";
}
