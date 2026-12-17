"use client";

import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const ISO_TIME = /^\d{2}:\d{2}$/;

const STEP_MINUTES = 15;
const FIRST_HOUR = 6;
const LAST_HOUR = 21;

type Slot = { value: string; label: string };
type Section = { heading: string; slots: Slot[] };

/** 06:00 → 21:00 in 15-minute steps, split into parts of the day. */
function buildSections(): Section[] {
  const morning: Slot[] = [];
  const afternoon: Slot[] = [];
  const evening: Slot[] = [];

  for (let minutes = FIRST_HOUR * 60; minutes <= LAST_HOUR * 60; minutes += STEP_MINUTES) {
    const hour = Math.floor(minutes / 60);
    const value = `${String(hour).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
    const slot = { value, label: formatTime(value) };

    if (hour < 12) morning.push(slot);
    else if (hour < 17) afternoon.push(slot);
    else evening.push(slot);
  }

  return [
    { heading: "Morning", slots: morning },
    { heading: "Afternoon", slots: afternoon },
    { heading: "Evening", slots: evening },
  ];
}

const SECTIONS = buildSections();
const ALL_SLOTS = SECTIONS.flatMap((section) => section.slots.map((slot) => slot.value));

/**
 * Tap-a-slot time picker. No typing, no tiny spinner arrows — the times a
 * detailing job actually starts at, grouped by part of the day.
 */
export function TimeField({
  id,
  value,
  onChange,
  placeholder = "Pick a time",
  disabled,
}: {
  id: string;
  value: string | null | undefined;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const filled = Boolean(value && ISO_TIME.test(value));

  // An imported booking can sit off the 15-minute grid (say 07:40). Keep it
  // selectable instead of silently dropping it.
  const offGrid = filled && !ALL_SLOTS.includes(value as string);

  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn(
            "h-12 w-full justify-start gap-2.5 rounded-xl px-3 text-left text-[15px] font-normal",
            !filled && "text-muted-foreground",
          )}
        >
          <Clock className="size-4 shrink-0 text-slate-400" />
          {filled ? formatTime(value as string) : placeholder}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={6}
        collisionPadding={12}
        className="w-(--radix-popover-trigger-width) min-w-72 p-0"
        onOpenAutoFocus={(event) => {
          if (window.matchMedia("(max-width: 640px)").matches) event.preventDefault();
        }}
      >
        <SlotList value={filled ? (value as string) : null} offGrid={offGrid} onPick={pick} />
      </PopoverContent>
    </Popover>
  );
}

function SlotList({
  value,
  offGrid,
  onPick,
}: {
  value: string | null;
  offGrid: boolean;
  onPick: (value: string) => void;
}) {
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Open on the chosen time rather than at 6am.
    selectedRef.current?.scrollIntoView({ block: "center" });
  }, []);

  const sections: Section[] = offGrid && value
    ? [{ heading: "Chosen", slots: [{ value, label: formatTime(value) }] }, ...SECTIONS]
    : SECTIONS;

  return (
    <div className="max-h-[min(20rem,var(--radix-popover-content-available-height))] overflow-y-auto overscroll-contain p-2">
      {sections.map((section) => (
        <div key={section.heading} className="mb-1 last:mb-0">
          <p className="px-1.5 py-1.5 text-xs font-medium text-muted-foreground">
            {section.heading}
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {section.slots.map((slot) => {
              const selected = slot.value === value;
              return (
                <button
                  key={`${section.heading}-${slot.value}`}
                  ref={selected ? selectedRef : undefined}
                  type="button"
                  onClick={() => onPick(slot.value)}
                  className={cn(
                    "h-11 rounded-lg border text-sm font-medium transition-colors",
                    selected
                      ? "border-brand-600 bg-brand-600 text-white"
                      : "border-transparent bg-slate-50 text-slate-700 hover:bg-slate-100",
                  )}
                >
                  {slot.label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
