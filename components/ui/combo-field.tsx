"use client";

import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type ComboOption = {
  /** Unique key, e.g. "New Zealand|Otago|Dunedin". */
  value: string;
  label: string;
  /** Shown dimmed on the right, e.g. the state for a duplicate city name. */
  hint?: string;
  /** Options with `pinned` are listed first, under `pinnedHeading`. */
  pinned?: boolean;
};

const MAX_VISIBLE = 60;

/**
 * The one dropdown of this dashboard. Every picker — location, service,
 * technician, filters — uses it, so they all look and behave the same.
 *
 * It is a Popover, not a Radix Select, on purpose: Select locks body scroll
 * while it is open, which makes the scrollbar disappear and the page jump
 * sideways. A Popover leaves the page alone.
 */

export function ComboField({
  id,
  placeholder,
  searchPlaceholder,
  emptyText,
  options,
  value,
  onSelect,
  onClear,
  onCreate,
  createLabel,
  disabled,
  pinnedHeading = "Your areas",
  restHeading = "All locations",
  clearable = true,
  searchable,
}: {
  id: string;
  placeholder: string;
  searchPlaceholder: string;
  emptyText: string;
  options: ComboOption[];
  value: string | null;
  onSelect: (option: ComboOption) => void;
  onClear: () => void;
  onCreate?: (name: string) => void;
  createLabel?: (name: string) => string;
  disabled?: boolean;
  /** Heading above the pinned options. */
  pinnedHeading?: string;
  /** Heading above the rest, used only when something is pinned. */
  restHeading?: string;
  /** A clear (x) button on the trigger. Off for required fields. */
  clearable?: boolean;
  /** Search box. Defaults to on for a long list, and for any list you can add to. */
  searchable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  // A list you can add to always gets its box, however short it is: the
  // "Add ..." row only appears once something has been typed, so without the
  // box a six-city state like Arkansas could never be added to at all.
  const showSearch = searchable ?? (options.length >= 8 || Boolean(onCreate));

  const selected = useMemo(
    () => options.find((option) => option.value === value) ?? null,
    [options, value],
  );

  const { pinned, rest, hiddenCount } = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const matches = needle
      ? options.filter(
          (option) =>
            option.label.toLowerCase().includes(needle) ||
            option.hint?.toLowerCase().includes(needle),
        )
      : options;

    const pinnedMatches = matches.filter((option) => option.pinned);
    const others = matches.filter((option) => !option.pinned);
    const visible = others.slice(0, MAX_VISIBLE);

    return {
      pinned: pinnedMatches,
      rest: visible,
      hiddenCount: others.length - visible.length,
    };
  }, [options, search]);

  const canCreate =
    Boolean(onCreate) &&
    search.trim().length > 1 &&
    !options.some((option) => option.label.toLowerCase() === search.trim().toLowerCase());

  return (
    <div className="relative">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className={cn(
              "h-12 w-full justify-between rounded-xl px-3 text-left text-[15px] font-normal",
              !selected && "text-muted-foreground",
              value && "pr-16",
            )}
          >
            <span className="truncate">{selected?.label ?? placeholder}</span>
            <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-(--radix-popover-trigger-width) p-0"
          onOpenAutoFocus={(event) => {
            // Keep the mobile keyboard from covering the list on open.
            if (window.matchMedia("(max-width: 640px)").matches) event.preventDefault();
          }}
        >
          <Command shouldFilter={false}>
            {showSearch ? (
              <CommandInput
                placeholder={searchPlaceholder}
                value={search}
                onValueChange={setSearch}
              />
            ) : null}
            <CommandList className="max-h-64">
              {pinned.length === 0 && rest.length === 0 && !canCreate ? (
                <CommandEmpty>{emptyText}</CommandEmpty>
              ) : null}

              {pinned.length > 0 ? (
                <CommandGroup heading={pinnedHeading}>
                  {pinned.map((option) => (
                    <Row
                      key={option.value}
                      option={option}
                      selected={option.value === value}
                      onSelect={() => {
                        onSelect(option);
                        setSearch("");
                        setOpen(false);
                      }}
                    />
                  ))}
                </CommandGroup>
              ) : null}

              {rest.length > 0 ? (
                <CommandGroup heading={pinned.length > 0 ? restHeading : undefined}>
                  {rest.map((option) => (
                    <Row
                      key={option.value}
                      option={option}
                      selected={option.value === value}
                      onSelect={() => {
                        onSelect(option);
                        setSearch("");
                        setOpen(false);
                      }}
                    />
                  ))}
                  {hiddenCount > 0 ? (
                    <p className="px-2 py-1.5 text-xs text-muted-foreground">
                      +{hiddenCount} more — keep typing to narrow it down
                    </p>
                  ) : null}
                </CommandGroup>
              ) : null}

              {canCreate && onCreate ? (
                <CommandGroup>
                  <CommandItem
                    value={`__create__${search}`}
                    onSelect={() => {
                      onCreate(search.trim());
                      setSearch("");
                      setOpen(false);
                    }}
                    className="text-brand-700"
                  >
                    <Plus className="size-4" />
                    {createLabel?.(search.trim()) ?? `Add “${search.trim()}”`}
                  </CommandItem>
                </CommandGroup>
              ) : null}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {value && clearable && !disabled ? (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear"
          className="absolute top-1/2 right-9 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
        >
          <X className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

function Row({
  option,
  selected,
  onSelect,
}: {
  option: ComboOption;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <CommandItem value={option.value} onSelect={onSelect} className="min-h-11">
      <Check className={cn("size-4", selected ? "opacity-100 text-brand-600" : "opacity-0")} />
      <span className="truncate">{option.label}</span>
      {option.hint ? (
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">{option.hint}</span>
      ) : null}
    </CommandItem>
  );
}
