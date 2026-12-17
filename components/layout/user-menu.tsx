"use client";

import { LogOut, UserRound } from "lucide-react";

import { logoutAction } from "@/lib/actions/auth";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import Link from "next/link";

function initialsOf(name: string) {
  return (
    name
      .split(" ")
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "DD"
  );
}

export function UserMenu({ displayName, email }: { displayName: string; email: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="tap-target flex items-center gap-2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {/* Decorative: the initials repeat the name beside them, and read out
            as a stray letter in the button's spoken name. */}
        <span
          aria-hidden
          className="brand-gradient-soft flex size-9 items-center justify-center rounded-full text-xs font-semibold text-brand-700 ring-1 ring-brand-100"
        >
          {initialsOf(displayName)}
        </span>
        <span className="hidden text-sm font-medium text-slate-700 lg:inline">{displayName}</span>
        {/* The button says the name on screen and "<name>, account menu" out
            loud — no aria-label, so the two can never drift apart. */}
        <span className="sr-only">{displayName}, account menu</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold text-slate-900">{displayName}</span>
          <span className="text-xs font-normal text-muted-foreground">{email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <UserRound className="size-4" />
            Account
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild variant="destructive">
          <form action={logoutAction}>
            <button type="submit" className="flex w-full items-center gap-2">
              <LogOut className="size-4" />
              Log out
            </button>
          </form>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
