"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";

import { ChipGroup } from "@/components/ui/chip-group";
import { Input } from "@/components/ui/input";
import { startProgress } from "@/lib/progress";
import type { CustomerFilters, CustomerSort } from "@/lib/queries/customers";

const SORTS: { value: CustomerSort; label: string }[] = [
  { value: "recent", label: "Recent" },
  { value: "jobs", label: "Most jobs" },
  { value: "spend", label: "Biggest spend" },
  { value: "name", label: "A–Z" },
];

/**
 * Search and sort live in the URL, so a filtered list can be bookmarked and
 * the back button behaves.
 */
export function CustomerFilterBar({
  filters,
  countries,
}: {
  filters: CustomerFilters;
  countries: string[];
}) {
  const router = useRouter();
  const [search, setSearch] = useState(filters.q ?? "");
  const applied = useRef(filters.q ?? "");

  const apply = (next: Partial<Record<string, string | null>>) => {
    const params = new URLSearchParams();
    const merged = {
      q: filters.q ?? null,
      country: filters.country ?? null,
      sort: filters.sort === "recent" ? null : filters.sort,
      ...next,
    };
    for (const [key, value] of Object.entries(merged)) {
      if (value) params.set(key, value);
    }
    const query = params.toString();
    // The server re-groups the bookings, so the bar runs until they arrive.
    startProgress();
    router.push(query ? `/customers?${query}` : "/customers");
  };

  // Typing searches on its own after a pause; no button to find.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (applied.current === search) return;
      applied.current = search;
      apply({ q: search.trim() || null });
    }, 400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Name, phone, city or vehicle"
          aria-label="Search customers"
          className="h-11 rounded-xl pr-9 pl-9"
        />
        {search ? (
          <button
            type="button"
            onClick={() => setSearch("")}
            className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
            aria-label="Clear search"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {countries.length > 1 ? (
          <ChipGroup
            name="customer-country"
            label="Country"
            value={filters.country ?? "all"}
            pendingOnChange
            onChange={(value) => apply({ country: value === "all" ? null : value })}
            options={[
              { value: "all", label: "All countries" },
              ...countries.map((country) => ({ value: country, label: country })),
            ]}
          />
        ) : null}

        <ChipGroup
          name="customer-sort"
          label="Sort"
          value={filters.sort}
          pendingOnChange
          onChange={(value) => apply({ sort: value === "recent" ? null : value })}
          options={SORTS}
        />
      </div>
    </div>
  );
}
