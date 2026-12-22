import { Suspense } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { CountryDialCodes } from "@/components/layout/country-dial-codes";
import { HeaderUser, HeaderUserSkeleton } from "@/components/layout/header-user";
import { MobileNav } from "@/components/layout/mobile-nav";
import { RouteProgress } from "@/components/layout/route-progress";
import { Sidebar } from "@/components/layout/sidebar";
import {
  HeaderSkeleton,
  MobileNavSkeleton,
  SidebarSkeleton,
} from "@/components/layout/shell-skeletons";

/**
 * The nav reads the current pathname to highlight the active tab, which is
 * request data on dynamic routes — so each piece streams in behind its own
 * boundary and the page shell still prerenders.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh bg-app-canvas">
      {/* First stop for a keyboard: the sidebar is 6 links deep on every page. */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:rounded-xl focus:bg-brand-600 focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
      >
        Skip to content
      </a>

      {/* Before anything that renders a phone number. */}
      <Suspense fallback={null}>
        <CountryDialCodes />
      </Suspense>

      {/* Reads the query string, so it needs a boundary of its own. */}
      <Suspense fallback={null}>
        <RouteProgress />
      </Suspense>

      <Suspense fallback={<SidebarSkeleton />}>
        <Sidebar />
      </Suspense>

      <div className="lg:pl-64">
        <Suspense fallback={<HeaderSkeleton />}>
          <AppHeader
            userSlot={
              <Suspense fallback={<HeaderUserSkeleton />}>
                <HeaderUser />
              </Suspense>
            }
          />
        </Suspense>

        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-7xl outline-none px-4 pt-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>

      <Suspense fallback={<MobileNavSkeleton />}>
        <MobileNav />
      </Suspense>
    </div>
  );
}
