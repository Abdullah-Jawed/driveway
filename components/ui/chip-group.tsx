"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

export type ChipTone = "pending" | "reschedule" | "done" | "cancelled" | "paid" | "unpaid" | "brand";

export type ChipOption<T extends string> = {
  value: T;
  label: string;
  tone?: ChipTone;
};

const TONE_SELECTED: Record<ChipTone, string> = {
  pending: "border-status-pending bg-status-pending-bg text-status-pending-fg",
  reschedule: "border-status-reschedule bg-status-reschedule-bg text-status-reschedule-fg",
  done: "border-status-done bg-status-done-bg text-status-done-fg",
  cancelled: "border-status-cancelled bg-status-cancelled-bg text-status-cancelled-fg",
  paid: "border-status-paid bg-status-paid-bg text-status-paid-fg",
  unpaid: "border-status-unpaid bg-status-unpaid-bg text-status-unpaid-fg",
  brand: "border-brand-600 bg-brand-50 text-brand-700",
};

const TONE_DOT: Record<ChipTone, string> = {
  pending: "bg-status-pending",
  reschedule: "bg-status-reschedule",
  done: "bg-status-done",
  cancelled: "bg-status-cancelled",
  paid: "bg-status-paid",
  unpaid: "bg-status-unpaid",
  brand: "bg-brand-600",
};

/**
 * Segmented chips instead of a dropdown: every option is visible, one tap to
 * choose, and no overlay that locks the page scroll. Built on real radio
 * inputs, so arrow keys and screen readers work for free.
 *
 * A chip that fetches from the server moves the moment it is tapped, before
 * the answer comes back. The guess is remembered with the value it was made
 * from, so when the real value lands — the chosen one, or the old one if the
 * request failed — the guess stops applying on its own.
 */
export function ChipGroup<T extends string>({
  name,
  options,
  value,
  onChange,
  label,
  className,
  pendingOnChange,
}: {
  name: string;
  options: ChipOption<T>[];
  value: T | null | undefined;
  onChange: (value: T) => void;
  label?: string;
  className?: string;
  /** Set when choosing reloads data: the chip then shows a spinner while it does. */
  pendingOnChange?: boolean;
}) {
  const [guess, setGuess] = useState<{ from: T | null; to: T } | null>(null);
  const current = guess && guess.from === (value ?? null) ? guess.to : value;
  const waiting = pendingOnChange && current !== value;

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("flex flex-wrap gap-2", className)}
    >
      {options.map((option) => {
        const tone = option.tone ?? "brand";
        const selected = current === option.value;
        const id = `${name}-${option.value}`;
        return (
          <label
            key={option.value}
            htmlFor={id}
            className={cn(
              "flex h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors select-none",
              "focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-1",
              selected
                ? TONE_SELECTED[tone]
                : "border-border bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50",
            )}
          >
            <input
              id={id}
              type="radio"
              name={name}
              value={option.value}
              checked={selected}
              onChange={() => {
                setGuess({ from: value ?? null, to: option.value });
                onChange(option.value);
              }}
              className="sr-only"
            />
            {waiting && selected ? (
              <Loader2 aria-hidden className="size-3 animate-spin text-current" />
            ) : (
              <span
                aria-hidden
                className={cn(
                  "size-2 rounded-full transition-colors",
                  selected ? TONE_DOT[tone] : "bg-slate-400",
                )}
              />
            )}
            {option.label}
          </label>
        );
      })}
    </div>
  );
}
