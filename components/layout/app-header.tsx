"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { Logo } from "@/components/brand/logo";
import { GlobalSearch } from "@/components/layout/global-search";
import { pageTitle } from "@/lib/nav";

/** `userSlot` is a server component streamed in behind a Suspense boundary. */
export function AppHeader({ userSlot }: { userSlot?: ReactNode }) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-white/90 px-4 backdrop-blur lg:px-8">
      <div className="lg:hidden">
        <Logo showWordmark={false} />
      </div>
      <h1 className="truncate text-base font-semibold text-slate-900 lg:text-lg">
        {pageTitle(pathname)}
      </h1>

      <div className="ml-auto flex items-center gap-2">
        <GlobalSearch />
        {userSlot}
      </div>
    </header>
  );
}
