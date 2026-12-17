"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Reads a media query without touching state in an effect.
 *
 * Portals escape their wrapper, so a Tailwind `lg:hidden` on the parent cannot
 * hide a dialog's content. Anything that renders a portal has to pick the
 * mobile or desktop variant in JavaScript, which is what this is for.
 *
 * The server snapshot is `false`: mobile first, matching how the CSS is written.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
