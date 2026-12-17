"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  addDaysToDateString,
  formatDate,
  parseLocalDate,
  toDateString,
  todayInTimezone,
  weekdayOf,
} from "@/lib/format";
import { cn } from "@/lib/utils";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Calendar in a popover, same trigger as every other picker in the app.
 *
 * Dates travel as plain "yyyy-MM-dd" strings and are parsed with
 * `parseLocalDate`, never `new Date("yyyy-MM-dd")` — that would read as UTC
 * and land on the wrong day in Texas.
 */
export function DateField({
  id,
  value,
  onChange,
  timeZone,
  placeholder = "Pick a date",
  disabled,
}: {
  id: string;
  value: string | null | undefined;
  onChange: (value: string) => void;
  /** Timezone the booking happens in, so "Today" means today *there*. */
  timeZone?: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);

  const filled = Boolean(value && ISO_DATE.test(value));
  const selected = filled ? parseLocalDate(value as string) : undefined;

  const today = todayInTimezone(
    timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  );

  const shortcuts = [
    { label: "Today", date: today },
    { label: "Tomorrow", date: addDaysToDateString(today, 1) },
    { label: "Next week", date: addDaysToDateString(today, 7) },
  ];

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
          <CalendarDays className="size-4 shrink-0 text-slate-400" />
          {filled ? (
            <span className="truncate">
              {formatDate(value as string)}
              <span className="ml-2 text-muted-foreground">{weekdayOf(value as string)}</span>
            </span>
          ) : (
            placeholder
          )}
        </Button>
      </PopoverTrigger>

      {/* Cap the height to what the viewport actually has, so the shortcuts
          never end up above the top edge on a short phone screen. */}
      <PopoverContent
        align="start"
        sideOffset={6}
        collisionPadding={12}
        className="max-h-(--radix-popover-content-available-height) w-auto overflow-y-auto overscroll-contain p-0"
      >
        <div className="flex flex-wrap gap-1.5 border-b border-border p-2.5">
          {shortcuts.map((shortcut) => (
            <button
              key={shortcut.label}
              type="button"
              onClick={() => pick(shortcut.date)}
              className={cn(
                "h-9 rounded-full border px-3.5 text-sm font-medium transition-colors",
                value === shortcut.date
                  ? "border-brand-600 bg-brand-50 text-brand-700"
                  : "border-border text-slate-600 hover:border-slate-300 hover:bg-slate-50",
              )}
            >
              {shortcut.label}
            </button>
          ))}
        </div>

        <Calendar
          mode="single"
          autoFocus
          selected={selected}
          defaultMonth={selected ?? parseLocalDate(today)}
          today={parseLocalDate(today)}
          onSelect={(date) => {
            if (date) pick(toDateString(date));
          }}
          className="[--cell-size:--spacing(10)] p-2.5"
        />
      </PopoverContent>
    </Popover>
  );
}
