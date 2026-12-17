"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  LayoutDashboard,
  Loader2,
  Plus,
  Search,
  Settings,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import type { SearchHit } from "@/app/api/search/route";
import { formatDateCompact, formatMoney, formatPhone, formatTime } from "@/lib/format";
import { startProgress } from "@/lib/progress";

const PAGES = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Bookings", href: "/bookings", icon: Search },
  { label: "Calendar", href: "/calendar", icon: CalendarDays },
  { label: "Customers", href: "/customers", icon: Users },
  { label: "Settings", href: "/settings", icon: Settings },
];

/**
 * ⌘K over every booking. The search runs on the server — the browser never
 * holds the whole book — and cmdk's own filtering is switched off so the
 * server's matches are shown exactly as they came back.
 */
export function GlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState("");
  const latest = useRef(0);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  // No state is set straight away here: the React Compiler forbids it, and the
  // search is debounced anyway, so everything happens inside the timer.
  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) return;

    const ticket = ++latest.current;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(term)}`);
        const data = (await response.json()) as { hits?: SearchHit[] };
        // A slower earlier request must not overwrite a newer answer.
        if (ticket !== latest.current) return;
        setHits(data.hits ?? []);
      } catch {
        if (ticket === latest.current) setHits([]);
      } finally {
        if (ticket === latest.current) setLoading(false);
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [query]);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      setQuery("");
      setSelected("");
      startProgress();
      router.push(href);
    },
    [router],
  );

  const term = query.trim().toLowerCase();
  const pages = PAGES.filter((page) => !term || page.label.toLowerCase().includes(term));
  // Hits belong to the term that fetched them, so a half-deleted query shows none.
  const visibleHits = term.length >= 2 ? hits : [];
  const searching = loading && term.length >= 2;

  // Enter should open the first booking, not the "New booking" row that cmdk
  // would otherwise keep highlighted. A selection that no longer exists — the
  // usual case after new results arrive — falls back to the top of the list.
  const values = [...visibleHits.map((hit) => hit.id), "new-booking", ...pages.map((p) => p.href)];
  const active = values.includes(selected) ? selected : (values[0] ?? "");

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="tap-target hidden h-10 gap-2 rounded-xl px-3 font-normal text-muted-foreground lg:flex"
      >
        <Search className="size-4" />
        Search bookings
        <kbd className="ml-6 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">
          ⌘K
        </kbd>
      </Button>

      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen(true)}
        className="tap-target rounded-xl lg:hidden"
      >
        <Search className="size-5" />
        <span className="sr-only">Search</span>
      </Button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search"
        description="Search bookings by name, phone, vehicle or address."
        className="top-[12%] sm:top-1/4"
      >
        {/* cmdk's own filtering is off: the server already decided what matches,
            and re-filtering here would hide hits that matched on an address. */}
        <Command shouldFilter={false} value={active} onValueChange={setSelected}>
          <CommandInput
            placeholder="Name, phone, vehicle or address…"
            value={query}
            onValueChange={setQuery}
            autoFocus
          />
          <CommandList className="max-h-[60vh]">
            {searching ? (
              <div className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Searching…
              </div>
            ) : null}

            {!searching && term.length >= 2 && visibleHits.length === 0 && pages.length === 0 ? (
              <CommandEmpty>Nothing matched “{query}”.</CommandEmpty>
            ) : null}

            {visibleHits.length > 0 ? (
              <CommandGroup heading="Bookings">
                {visibleHits.map((hit) => (
                  <CommandItem
                    key={hit.id}
                    value={hit.id}
                    onSelect={() => go(`/bookings/${hit.id}`)}
                    className="gap-3"
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium text-slate-900">
                        {hit.customer_name}
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          #{hit.booking_number}
                        </span>
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {formatPhone(hit.phone, hit.country)} · {hit.vehicle} · {hit.city}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-muted-foreground">
                      <span className="block">
                        {formatDateCompact(hit.booking_date)} {formatTime(hit.booking_time)}
                      </span>
                      <span className="block">
                        {formatMoney(Number(hit.total_amount), hit.currency)}
                      </span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}

            <CommandGroup heading="Go to">
              <CommandItem
                value="new-booking"
                onSelect={() => go("/bookings/new")}
                className="gap-2"
              >
                <Plus className="size-4" />
                New booking
              </CommandItem>
              {pages.map((page) => (
                <CommandItem
                  key={page.href}
                  value={page.href}
                  onSelect={() => go(page.href)}
                  className="gap-2"
                >
                  <page.icon className="size-4" />
                  {page.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
