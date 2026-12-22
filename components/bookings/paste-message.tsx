"use client";

import { useMemo, useState } from "react";
import { ClipboardPaste, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  formatDate,
  formatMoney,
  formatPhone,
  formatTime,
  weekdayOf,
} from "@/lib/format";
import { parseBookingMessage, type ParsedBooking } from "@/lib/bookings/parse-message";
import type { ServiceArea } from "@/lib/queries/locations";
import { currencyFor, type Country } from "@/lib/countries";

const EXAMPLE = `Name : Slader Niue
Address : 79 Avon Road, Clifton, Invercargill 9812
Phone number : 0275248512
Job : Subaru S4 (interior+exterior)
Price : $260
Date/Day : 18 November Wednesday
Time : 9:00AM`;

/**
 * Paste the WhatsApp message, see what was understood, fill the form.
 *
 * The preview is the point: the parser guesses, so nothing is applied until
 * the owner has read back what it found — and what it could not.
 */
export function PasteMessage({
  areas,
  countries,
  services,
  today,
  defaultCountry,
  onApply,
}: {
  /** The places we work, so a city in the address is recognised. */
  areas: ServiceArea[];
  countries: Country[];
  services: string[];
  /** Today in the booking's own timezone, for "tomorrow" and missing years. */
  today: string;
  defaultCountry: string;
  onApply: (values: ParsedBooking) => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");

  const cities = useMemo(() => [...new Set(areas.map((area) => area.city))], [areas]);

  const result = useMemo(
    () => parseBookingMessage(text, { cities, services, today }),
    [text, cities, services, today],
  );

  // The address names the country: a Midland job is a US one, so the preview
  // shows the phone and the money the way that country writes them.
  const country = useMemo(() => {
    const city = result.values.city?.toLowerCase();
    return areas.find((area) => area.city.toLowerCase() === city)?.country ?? defaultCountry;
  }, [areas, result.values.city, defaultCountry]);

  const rows = useMemo(
    () => describe(result.values, country, countries),
    [result.values, country, countries],
  );

  const apply = () => {
    onApply(result.values);
    setOpen(false);
    setText("");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-11 gap-2 rounded-xl">
          <ClipboardPaste className="size-4" />
          Paste a message
        </Button>
      </DialogTrigger>

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Paste a WhatsApp message</DialogTitle>
          <DialogDescription>
            Drop the message in and the form fills itself. Check what was read before applying.
          </DialogDescription>
        </DialogHeader>

        <Textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={EXAMPLE}
          rows={8}
          className="rounded-xl font-mono text-base md:text-sm"
          aria-label="Message"
        />

        {text.trim() ? (
          <div className="space-y-3">
            {rows.length > 0 ? (
              <dl className="divide-y divide-border rounded-xl border border-border">
                {rows.map((row) => (
                  <div key={row.label} className="flex gap-3 px-3 py-2 text-sm">
                    <dt className="w-28 shrink-0 text-muted-foreground">{row.label}</dt>
                    <dd className="min-w-0 flex-1 font-medium break-words text-slate-900">
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-muted-foreground">
                Nothing recognised yet. The labels can be anything — name, phone, address, job,
                price, date, time.
              </p>
            )}

            {result.warnings.map((warning) => (
              <p
                key={warning}
                className="flex items-start gap-2 rounded-xl bg-status-reschedule-bg p-2.5 text-sm text-status-reschedule-fg"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{warning}</span>
              </p>
            ))}

            {result.missing.length > 0 ? (
              <p className="text-sm text-muted-foreground">
                Still to fill in by hand: {result.missing.join(", ")}.
              </p>
            ) : null}
          </div>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={apply} disabled={rows.length === 0}>
            Fill the form
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The parsed values as a person reads them, not as the form stores them. */
function describe(values: ParsedBooking, country: string, countries: Country[]) {
  const currency = currencyFor(countries, country);
  const rows: { label: string; value: string }[] = [];
  const add = (label: string, value?: string) => {
    if (value) rows.push({ label, value });
  };

  add("Name", values.customer_name);
  add("Phone", values.phone ? formatPhone(values.phone, country) : undefined);
  add(
    "Address",
    [values.address, values.city, values.postcode].filter(Boolean).join(", ") || undefined,
  );
  add("Vehicle", values.vehicle);
  add("Service", values.service_name);
  add("Add-ons", values.addons?.length ? values.addons.join(", ") : undefined);
  add("Price", values.price !== undefined ? formatMoney(values.price, currency) : undefined);
  add(
    "Date",
    values.booking_date
      ? `${formatDate(values.booking_date)} · ${weekdayOf(values.booking_date)}`
      : undefined,
  );
  add("Time", values.booking_time ? formatTime(values.booking_time) : undefined);
  add("Notes", values.notes);

  return rows;
}
