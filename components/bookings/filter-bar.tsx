"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { startProgress } from "@/lib/progress";
import {
  endOfMonth,
  endOfWeek,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ListFilter, Loader2, Search, X } from "lucide-react";

import { LocationPicker } from "@/components/locations/location-picker";
import { Button } from "@/components/ui/button";
import { ComboField } from "@/components/ui/combo-field";
import { DateField } from "@/components/ui/date-field";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  SORT_OPTIONS,
  activeFilterCount,
  filtersToQuery,
  type BookingFilters,
} from "@/lib/bookings/filters";
import { addDaysToDateString, parseLocalDate, toDateString, todayInTimezone } from "@/lib/format";
import type { LocationTree, ServiceArea } from "@/lib/queries/locations";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import {
  CANCELLATION_REASONS,
  CANCELLATION_REASON_LABEL,
  JOB_STATUSES,
  JOB_STATUS_LABEL,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABEL,
} from "@/lib/validation/booking";
import type { JobStatus } from "@/types/database";
import { defaultTimeZone, findCountry, type Country } from "@/lib/countries";

type Props = {
  filters: BookingFilters;
  tree: LocationTree;
  countries: Country[];
  serviceAreas: ServiceArea[];
  technicians: { id: string; name: string }[];
};

/**
 * NZ and Texas are a day apart, so "today" follows the country in view — from
 * that country's own clock in Settings, not from a list of names in here.
 */
function timezoneFor(countries: Country[], country: string | null) {
  const match = findCountry(countries, country);
  if (match) return match.timeZone;
  return Intl.DateTimeFormat().resolvedOptions().timeZone || defaultTimeZone(countries);
}

type Preset = { key: string; label: string; from: string; to: string };

function buildPresets(countries: Country[], country: string | null): Preset[] {
  const today = todayInTimezone(timezoneFor(countries, country));
  const asDate = parseLocalDate(today);
  const week = { weekStartsOn: 1 } as const;

  const nextWeekStart = toDateString(startOfWeek(parseLocalDate(addDaysToDateString(today, 7)), week));
  const nextWeekEnd = toDateString(endOfWeek(parseLocalDate(addDaysToDateString(today, 7)), week));

  return [
    { key: "today", label: "Today", from: today, to: today },
    {
      key: "tomorrow",
      label: "Tomorrow",
      from: addDaysToDateString(today, 1),
      to: addDaysToDateString(today, 1),
    },
    {
      key: "this_week",
      label: "This week",
      from: toDateString(startOfWeek(asDate, week)),
      to: toDateString(endOfWeek(asDate, week)),
    },
    { key: "next_week", label: "Next week", from: nextWeekStart, to: nextWeekEnd },
    {
      key: "this_month",
      label: "This month",
      from: toDateString(startOfMonth(asDate)),
      to: toDateString(endOfMonth(asDate)),
    },
  ];
}

export function BookingsFilterBar({
  filters,
  tree,
  countries,
  serviceAreas,
  technicians,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  // Only one of the two panels may exist: both render into a portal, where a
  // CSS-only `lg:hidden` on the wrapper would not reach them.
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const [search, setSearch] = useState(filters.q ?? "");
  const searchRef = useRef(filters.q ?? "");

  const presets = useMemo(
    () => buildPresets(countries, filters.country),
    [countries, filters.country],
  );
  const count = activeFilterCount(filters);

  /** Any change rewrites the URL, so every view is shareable and survives a refresh. */
  const apply = (patch: Partial<BookingFilters>) => {
    const next: BookingFilters = { ...filters, ...patch, page: 1 };
    const query = filtersToQuery(next);
    // The results come from the server: show the bar now, not when they land.
    startProgress();
    router.push(query ? `/bookings?${query}` : "/bookings", { scroll: false });
  };

  // Debounce the search box so typing does not fire a request per keystroke.
  useEffect(() => {
    if (search === (filters.q ?? "")) {
      searchRef.current = search;
      return;
    }
    const timer = window.setTimeout(() => {
      if (searchRef.current === search) return;
      searchRef.current = search;
      apply({ q: search.trim() || null });
    }, 400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const activePreset = presets.find(
    (preset) => preset.from === filters.from && preset.to === filters.to,
  );
  const activeKey = activePreset?.key ?? (!filters.from && !filters.to ? "all" : "custom");

  // The list comes back from the server, which takes a moment on a phone. The
  // chip moves on the tap and spins until the rows it asked for arrive; when
  // they do, the guess no longer matches the key it was made from and drops.
  const [guess, setGuess] = useState<{ from: string; to: string } | null>(null);
  const shownKey = guess && guess.from === activeKey ? guess.to : activeKey;
  const waitingFor = shownKey === activeKey ? null : shownKey;

  const choose = (key: string, patch: Partial<BookingFilters>) => {
    setGuess({ from: activeKey, to: key });
    apply(patch);
  };

  const fields = (
    <FilterFields
      filters={filters}
      tree={tree}
      countries={countries}
      serviceAreas={serviceAreas}
      technicians={technicians}
      apply={apply}
    />
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full min-w-0 sm:w-auto sm:flex-1 sm:max-w-sm">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name, phone, vehicle, address"
            aria-label="Search bookings"
            className="h-11 rounded-xl pr-9 pl-9"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </div>

        {/* Mobile: bottom sheet. Desktop: side panel. Same fields in both. */}
        {isDesktop ? (
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" className="h-11 gap-2 rounded-xl">
                <ListFilter className="size-4" />
                Filters
                {count > 0 ? <FilterCount count={count} /> : null}
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
              <SheetHeader>
                <SheetTitle>Filters</SheetTitle>
                <SheetDescription>Changes apply straight away.</SheetDescription>
              </SheetHeader>
              <div className="px-4 pb-6">{fields}</div>
            </SheetContent>
          </Sheet>
        ) : (
          <Drawer open={open} onOpenChange={setOpen}>
            <DrawerTrigger asChild>
              <Button variant="outline" className="h-11 gap-2 rounded-xl">
                <ListFilter className="size-4" />
                Filters
                {count > 0 ? <FilterCount count={count} /> : null}
              </Button>
            </DrawerTrigger>
            <DrawerContent className="max-h-[85dvh]">
              <DrawerHeader className="text-left">
                <DrawerTitle>Filters</DrawerTitle>
                <DrawerDescription>
                  Narrow the list down. Changes apply straight away.
                </DrawerDescription>
              </DrawerHeader>
              <div className="overflow-y-auto px-4 pb-2">{fields}</div>
              <DrawerFooter className="flex-row gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    startProgress();
                    router.push("/bookings");
                  }}
                >
                  Clear all
                </Button>
                <Button className="flex-1" onClick={() => setOpen(false)}>
                  Done
                </Button>
              </DrawerFooter>
            </DrawerContent>
          </Drawer>
        )}

        <div className="min-w-0 flex-1 sm:w-48 sm:flex-none">
          <ComboField
            id="sort"
            placeholder="Sort"
            searchPlaceholder="Sort by..."
            emptyText="No option"
            clearable={false}
            options={SORT_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
            value={filters.sort}
            onSelect={(option) => apply({ sort: option.value as BookingFilters["sort"] })}
            onClear={() => apply({ sort: "date_desc" })}
          />
        </div>

        {count > 0 ? (
          <Button variant="ghost" className="h-11 gap-1.5" onClick={() => {
                    startProgress();
                    router.push("/bookings");
                  }}>
            <X className="size-4" />
            Clear
          </Button>
        ) : null}
      </div>

      {/* Date presets stay in the open, they are the filter used most. */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        <PresetChip
          label="All dates"
          active={shownKey === "all"}
          pending={waitingFor === "all"}
          onClick={() => choose("all", { from: null, to: null })}
        />
        {presets.map((preset) => (
          <PresetChip
            key={preset.key}
            label={preset.label}
            active={shownKey === preset.key}
            pending={waitingFor === preset.key}
            onClick={() => choose(preset.key, { from: preset.from, to: preset.to })}
          />
        ))}
      </div>
    </div>
  );
}

function FilterCount({ count }: { count: number }) {
  return (
    <span className="flex size-5 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">
      {count}
    </span>
  );
}

function PresetChip({
  label,
  active,
  pending,
  onClick,
}: {
  label: string;
  active: boolean;
  pending?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-busy={pending || undefined}
      className={cn(
        "h-10 shrink-0 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors",
        active
          ? "border-brand-600 bg-brand-50 text-brand-700"
          : "border-border bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50",
      )}
    >
      <span className="flex items-center gap-1.5">
        {pending ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : null}
        {label}
      </span>
    </button>
  );
}

function FilterFields({
  filters,
  tree,
  countries,
  serviceAreas,
  technicians,
  apply,
}: Props & { apply: (patch: Partial<BookingFilters>) => void }) {
  const toggleStatus = (status: JobStatus) => {
    const next = filters.status.includes(status)
      ? filters.status.filter((value) => value !== status)
      : [...filters.status, status];
    apply({ status: next });
  };

  return (
    <div className="space-y-5 py-2">
      <div className="space-y-2.5">
        <Label>Date range</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          <DateField
            id="filter-from"
            value={filters.from}
            onChange={(value) => apply({ from: value, to: filters.to ?? value })}
            placeholder="From"
            timeZone={timezoneFor(countries, filters.country)}
          />
          <DateField
            id="filter-to"
            value={filters.to}
            onChange={(value) => apply({ to: value, from: filters.from ?? value })}
            placeholder="To"
            timeZone={timezoneFor(countries, filters.country)}
          />
        </div>
      </div>

      <div className="space-y-2.5">
        <Label>Location</Label>
        <LocationPicker
          tree={tree}
          serviceAreas={serviceAreas}
          idPrefix="filter-location"
          layout="stack"
          showLabels={false}
          value={{
            country: filters.country ?? "",
            state: filters.state ?? "",
            city: filters.city ?? "",
          }}
          onChange={(value) =>
            apply({
              country: value.country || null,
              state: value.state || null,
              city: value.city || null,
            })
          }
        />
      </div>

      <div className="space-y-2.5">
        <Label>Job status</Label>
        <div className="flex flex-wrap gap-2">
          {JOB_STATUSES.map((status) => (
            <PresetChip
              key={status}
              label={JOB_STATUS_LABEL[status]}
              active={filters.status.includes(status)}
              onClick={() => toggleStatus(status)}
            />
          ))}
        </div>
      </div>

      {/* How many jobs the technician cancelled is a question this has to answer. */}
      <div className="space-y-2.5">
        <Label>Cancelled by</Label>
        <div className="flex flex-wrap gap-2">
          {CANCELLATION_REASONS.map((reason) => (
            <PresetChip
              key={reason}
              label={CANCELLATION_REASON_LABEL[reason].replace("Cancelled by ", "")}
              active={filters.reason === reason}
              onClick={() => apply({ reason: filters.reason === reason ? null : reason })}
            />
          ))}
        </div>
      </div>

      <div className="space-y-2.5">
        <Label>Payment</Label>
        <div className="flex flex-wrap gap-2">
          {PAYMENT_STATUSES.map((payment) => (
            <PresetChip
              key={payment}
              label={PAYMENT_STATUS_LABEL[payment]}
              active={filters.payment === payment}
              onClick={() => apply({ payment: filters.payment === payment ? null : payment })}
            />
          ))}
        </div>
      </div>

      {technicians.length > 0 ? (
        <div className="space-y-2.5">
          <Label>Technician</Label>
          <ComboField
            id="filter-technician"
            placeholder="Anyone"
            searchPlaceholder="Search technician..."
            emptyText="No technician found."
            options={technicians.map((technician) => ({
              value: technician.id,
              label: technician.name,
            }))}
            value={filters.technician}
            onSelect={(option) => apply({ technician: option.value })}
            onClear={() => apply({ technician: null })}
          />
        </div>
      ) : null}
    </div>
  );
}
