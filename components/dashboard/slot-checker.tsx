"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarSearch } from "lucide-react";

import { DaySchedule } from "@/components/bookings/form-helpers";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import { DateField } from "@/components/ui/date-field";
import { Label } from "@/components/ui/label";
import { TimeField } from "@/components/ui/time-field";

export type SlotCountry = { country: string; timeZone: string; today: string };

/**
 * "Can I fit a job in on Saturday at 10?" — the question that used to mean
 * scrolling the spreadsheet. Picks a day and a time, shows what is already
 * booked there and warns about anything within two hours.
 */
export function SlotChecker({ countries }: { countries: SlotCountry[] }) {
  const [country, setCountry] = useState(countries[0]?.country ?? "");
  const active = countries.find((entry) => entry.country === country) ?? countries[0];
  const [date, setDate] = useState(active?.today ?? "");
  const [time, setTime] = useState("09:00");

  const bookHref = `/bookings/new?date=${date}&time=${time}`;

  return (
    <section className="card-surface p-4">
      <header className="flex items-center gap-2">
        <CalendarSearch className="size-4 text-brand-600" aria-hidden />
        <h2 className="text-sm font-semibold text-slate-900">Check a slot</h2>
      </header>
      <p className="mt-1 text-xs text-muted-foreground">
        Pick a day and a time to see what is already booked there.
      </p>

      {countries.length > 1 ? (
        <div className="mt-3">
          <ChipGroup
            name="slot-country"
            value={country}
            onChange={(next) => {
              setCountry(next);
              const picked = countries.find((entry) => entry.country === next);
              // "Today" means today *there*, so the day follows the country.
              if (picked && date === active?.today) setDate(picked.today);
            }}
            options={countries.map((entry) => ({ value: entry.country, label: entry.country }))}
          />
        </div>
      ) : null}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="slot-date">Date</Label>
          <DateField
            id="slot-date"
            value={date}
            onChange={setDate}
            timeZone={active?.timeZone}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="slot-time">Time</Label>
          <TimeField id="slot-time" value={time} onChange={setTime} />
        </div>
      </div>

      <div className="mt-3">
        <DaySchedule date={date} time={time} country={country || undefined} showWhenEmpty />
      </div>

      <Button asChild className="mt-3 w-full sm:w-auto">
        <Link href={bookHref}>Book this slot</Link>
      </Button>
    </section>
  );
}
