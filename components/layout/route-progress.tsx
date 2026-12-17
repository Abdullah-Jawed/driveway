"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";

import {
  finishProgress,
  getProgress,
  getServerProgress,
  startProgress,
  subscribeProgress,
} from "@/lib/progress";

/**
 * A 3px bar across the top of the window for the whole of a navigation.
 * It sits above everything and moves nothing, so the page never jumps — the
 * one thing a loading indicator must not do to a form someone is filling in.
 */
export function RouteProgress() {
  const state = useSyncExternalStore(subscribeProgress, getProgress, getServerProgress);
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // The new URL is on screen: the navigation is over, whatever started it.
  useEffect(() => {
    finishProgress();
  }, [pathname, searchParams]);

  // Every in-app link starts the bar. Catching the click in the capture phase
  // means it runs before Next's router, so the bar is already moving when the
  // request goes out.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const anchor = (event.target as HTMLElement | null)?.closest?.("a");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("tel:") || href.startsWith("mailto:")) {
        return;
      }

      const next = new URL(anchor.href, window.location.href);
      if (next.origin !== window.location.origin) return;
      // Same page, same query: nothing will load, so nothing should spin.
      if (next.pathname === window.location.pathname && next.search === window.location.search) {
        return;
      }

      startProgress();
    };

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (state === null) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px]"
      role="progressbar"
      aria-label="Loading"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(state.value)}
    >
      {/* The fade is a separate beat from the slide: fading at 100% would hide
          the bar exactly as it arrives, which is what makes a fast page look
          like the bar broke halfway. */}
      <div
        className="brand-gradient h-full shadow-[0_0_10px_rgba(12,98,197,0.7)] transition-[width,opacity] duration-[260ms] ease-out"
        style={{ width: `${state.value}%`, opacity: state.fading ? 0 : 1 }}
      />
    </div>
  );
}
