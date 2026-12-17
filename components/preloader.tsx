"use client";

import { useEffect, useRef } from "react";

import { LogoMark } from "@/components/brand/logo";

const SEEN_KEY = "dd:splash-seen";

/**
 * Blocking snippet: if the splash was already shown in this browser session,
 * hide it before the first paint so a reload never flashes the logo again.
 */
export const splashScript = `try{if(sessionStorage.getItem('${SEEN_KEY}')==='1'){document.documentElement.classList.add('splash-seen')}}catch(e){}`;

/**
 * Branded splash, shown once per browser session (~0.95s) and never again
 * on client-side navigation. State lives in the DOM, not in React, so the
 * component never re-renders the app shell.
 */
export function Preloader() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let seen = true;
    try {
      seen = sessionStorage.getItem(SEEN_KEY) === "1";
    } catch {
      // storage blocked (private mode): treat as seen, skip the splash
    }
    if (seen) {
      el.hidden = true;
      return;
    }
    try {
      sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* ignore */
    }

    const fade = window.setTimeout(() => el.classList.add("opacity-0"), 650);
    const hide = window.setTimeout(() => {
      el.hidden = true;
    }, 950);

    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(hide);
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden
      className="dd-splash fixed inset-0 z-100 flex flex-col items-center justify-center gap-5 bg-white transition-opacity duration-300"
    >
      <LogoMark className="size-16" />
      <div className="h-1 w-32 overflow-hidden rounded-full bg-brand-100">
        <div className="h-full w-1/2 animate-[splash-bar_0.9s_ease-in-out_infinite] brand-gradient rounded-full" />
      </div>
    </div>
  );
}
