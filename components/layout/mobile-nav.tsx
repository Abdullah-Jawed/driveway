"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ClipboardPaste, Ellipsis, LogOut, Plus, Settings, UserRound } from "lucide-react";

import { logoutAction } from "@/lib/actions/auth";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { NAV_ITEMS, isActivePath } from "@/lib/nav";
import { cn } from "@/lib/utils";

const MOBILE_ITEMS = NAV_ITEMS.filter((item) => item.mobile);

const MORE_ITEMS = [
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/bookings/paste", label: "Paste WhatsApp message", icon: ClipboardPaste },
  { href: "/settings#account", label: "Account", icon: UserRound },
];

export function MobileNav() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  // No point floating a "new booking" button over a booking form.
  const onBookingForm = pathname === "/bookings/new" || pathname.endsWith("/edit");

  return (
    <>
      {/* Floating "new booking" button, parked above the tab bar */}
      {onBookingForm ? null : (
      <Link
        href="/bookings/new"
        aria-label="New booking"
        className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex size-14 items-center justify-center brand-gradient rounded-full text-white shadow-[var(--shadow-fab)] transition-transform active:scale-95 lg:hidden"
      >
        <Plus className="size-7" />
      </Link>
      )}

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <ul className="grid grid-cols-5">
          {MOBILE_ITEMS.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium",
                    active ? "text-brand-600" : "text-slate-500",
                  )}
                >
                  <item.icon className="size-5.5" />
                  {item.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className={cn(
                "flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium",
                moreOpen ? "text-brand-600" : "text-slate-500",
              )}
            >
              <Ellipsis className="size-5.5" />
              More
            </button>
          </li>
        </ul>
      </nav>

      <Drawer open={moreOpen} onOpenChange={setMoreOpen}>
        <DrawerContent>
          <DrawerHeader className="text-left">
            <DrawerTitle>More</DrawerTitle>
            <DrawerDescription>Settings and shortcuts</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-1 px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            {MORE_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                className="flex h-12 items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-slate-700 active:bg-slate-50"
              >
                <item.icon className="size-5 text-slate-400" />
                {item.label}
              </Link>
            ))}
            <form action={logoutAction}>
              <button
                type="submit"
                className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-medium text-destructive active:bg-destructive/5"
              >
                <LogOut className="size-5" />
                Log out
              </button>
            </form>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
