"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, TriangleAlert, UserCheck, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { JobStatusBadge } from "@/components/bookings/status-badge";
import {
  conflictsFor,
  type CustomerMatch,
  type DayBooking,
} from "@/lib/bookings/helpers";
import { formatDate, formatTime } from "@/lib/format";
import type { JobStatus } from "@/types/database";

/* -------------------------------------------------------------------------- */
/* Repeat customer                                                            */
/* -------------------------------------------------------------------------- */

export type RepeatCustomerCardProps = {
  phone: string;
  /** Off while editing: the booking already has its customer. */
  enabled: boolean;
  onApply: (match: CustomerMatch) => void;
};

/**
 * Watches the phone box and, when the number has been here before, offers to
 * fill the rest of the form from that customer's last booking. It never fills
 * anything on its own — a wrong auto-fill is worse than typing it again.
 */
export function RepeatCustomerCard({ phone, enabled, onApply }: RepeatCustomerCardProps) {
  // The lookup is stored with the number it answered. Rendering then compares
  // the two, so a result for an older number simply does not show — no state
  // has to be cleared inside the effect.
  const [result, setResult] = useState<{ phone: string; match: CustomerMatch | null } | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 7) return;

    // Typing is noisy; wait for a pause, and drop the answer if the number
    // changed again while the request was in flight.
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/bookings/customer?phone=${encodeURIComponent(phone)}`, {
          signal: controller.signal,
        });
        if (!response.ok) return;
        const data = (await response.json()) as { match: CustomerMatch | null };
        setResult({ phone, match: data.match });
      } catch {
        // An aborted or failed lookup is a silent no-op: it is only a shortcut.
      }
    }, 500);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [phone, enabled]);

  const match = result?.phone === phone ? result.match : null;
  if (!enabled || !match || dismissed === match.phone) return null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-brand-100 bg-brand-50/70 p-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
        <UserCheck className="size-4.5" aria-hidden />
      </span>

      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-slate-900">{match.customer_name} has booked before</p>
        <p className="text-slate-600">
          {match.bookings} {match.bookings === 1 ? "booking" : "bookings"} · last on{" "}
          <Link
            href={`/bookings/${match.last_booking_id}`}
            className="font-medium text-brand-700 underline-offset-2 hover:underline"
          >
            {formatDate(match.last_booking_date)}
          </Link>{" "}
          · {match.city}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <Button type="button" size="sm" className="h-9 rounded-lg" onClick={() => onApply(match)}>
          Use these details
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 rounded-lg"
          aria-label="Dismiss"
          onClick={() => setDismissed(match.phone)}
        >
          <X className="size-4" aria-hidden />
        </Button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* That day's diary                                                           */
/* -------------------------------------------------------------------------- */

export type DayScheduleProps = {
  date: string;
  time: string;
  /** The booking being edited, so it is not counted against itself. */
  excludeId?: string;
  /** Narrows the day to one country — jobs abroad are not a clash. */
  country?: string;
  /** Say so when the day is free instead of rendering nothing. */
  showWhenEmpty?: boolean;
};

/**
 * Shows what else is booked on the chosen day, and warns when another job sits
 * within two hours of this one — the detailer cannot be in two places at once.
 */
export function DaySchedule({ date, time, excludeId, country, showWhenEmpty }: DayScheduleProps) {
  const [loaded, setLoaded] = useState<{ date: string; bookings: DayBooking[] } | null>(null);

  useEffect(() => {
    if (!date) return;

    const controller = new AbortController();
    const load = async () => {
      try {
        const query = new URLSearchParams({ date });
        if (excludeId) query.set("exclude", excludeId);
        if (country) query.set("country", country);
        const response = await fetch(`/api/bookings/day?${query}`, { signal: controller.signal });
        if (!response.ok) return;
        const data = (await response.json()) as { bookings: DayBooking[] };
        setLoaded({ date, bookings: data.bookings });
      } catch {
        // Same as above: a hint, not a requirement.
      }
    };
    load();

    return () => controller.abort();
  }, [date, excludeId, country]);

  // Only this day's answer counts; anything else is left over from the last one.
  const answered = loaded?.date === date;
  const bookings = answered ? loaded.bookings : [];

  if (!date) return null;
  if (bookings.length === 0) {
    if (!showWhenEmpty || !answered) return null;
    return (
      <p className="flex items-center gap-2 rounded-xl border border-border bg-status-done-bg p-3 text-sm text-status-done-fg">
        <CalendarClock className="size-4 shrink-0" aria-hidden />
        Nothing booked on {formatDate(date)}
        {country ? ` in ${country}` : ""} — the slot is free.
      </p>
    );
  }

  const clashes = conflictsFor(time, bookings);
  const clashing = new Set(clashes.map((booking) => booking.id));

  return (
    <div className="space-y-3 rounded-xl border border-border bg-slate-50/80 p-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-slate-700">
        <CalendarClock className="size-4 text-slate-500" aria-hidden />
        {bookings.length} {bookings.length === 1 ? "job" : "jobs"} already booked on{" "}
        {formatDate(date)}
      </p>

      {clashes.length > 0 ? (
        <p className="flex items-start gap-2 rounded-lg bg-status-reschedule-bg p-2.5 text-sm text-status-reschedule-fg">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {clashes.length === 1 ? "A job is" : `${clashes.length} jobs are`} within two hours of{" "}
            {formatTime(time)}. Check the travel time between them.
          </span>
        </p>
      ) : null}

      <ul className="space-y-1.5">
        {bookings.map((booking) => (
          <li
            key={booking.id}
            className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg px-2 py-1.5 text-sm ${
              clashing.has(booking.id) ? "bg-status-reschedule-bg text-status-reschedule-fg" : "text-slate-600"
            }`}
          >
            <span className="font-semibold tabular-nums">{formatTime(booking.booking_time)}</span>
            <Link
              href={`/bookings/${booking.id}`}
              target="_blank"
              className="font-medium text-slate-900 underline-offset-2 hover:underline"
            >
              {booking.customer_name}
            </Link>
            <span className="text-slate-500">{booking.city}</span>
            <JobStatusBadge status={booking.job_status as JobStatus} reason={null} />
          </li>
        ))}
      </ul>
    </div>
  );
}
