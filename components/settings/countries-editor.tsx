"use client";

import { useMemo, useState, useTransition } from "react";
import { Globe2, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ComboField, type ComboOption } from "@/components/ui/combo-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  deleteAreaAction,
  deleteCountryAction,
  saveCountriesAction,
} from "@/lib/actions/locations";
import { currencySymbol } from "@/lib/format";
import type { CountryRow } from "@/types/database";

/** Countries are added rarely, so the common codes are a convenience, not a limit. */
const COMMON_CURRENCIES = [
  "NZD",
  "AUD",
  "USD",
  "CAD",
  "GBP",
  "EUR",
  "AED",
  "SGD",
  "ZAR",
  "INR",
  "PKR",
];

type Draft = {
  id?: string;
  name: string;
  code: string;
  currency: string;
  phone_code: string;
  trunk_prefix: string;
  default_timezone: string;
};

/** A city we work in or added ourselves, under the country it belongs to. */
export type OwnArea = { country: string; state: string; city: string };

function toDraft(row: CountryRow): Draft {
  return {
    id: row.id,
    name: row.name,
    code: row.code ?? "",
    currency: row.currency,
    phone_code: row.phone_code,
    trunk_prefix: row.trunk_prefix ?? "",
    default_timezone: row.default_timezone,
  };
}

function timeZoneOptions(): ComboOption[] {
  const zones =
    typeof Intl.supportedValuesOf === "function"
      ? Intl.supportedValuesOf("timeZone")
      : ["Pacific/Auckland", "America/Chicago", "Australia/Sydney", "UTC"];
  return zones.map((zone) => ({ value: zone, label: zone.replace(/_/g, " ") }));
}

/**
 * Every country the business works in, and the three facts the app needs about
 * each one: its currency, how its phone numbers dial, and what day it is there.
 * Adding Australia — or anywhere else — is this form plus a city, with no code
 * change behind it.
 */
export function CountriesEditor({
  countries,
  ownAreas,
}: {
  countries: CountryRow[];
  ownAreas: OwnArea[];
}) {
  const [rows, setRows] = useState<Draft[]>(() => countries.map(toDraft));
  const [dirty, setDirty] = useState(false);
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState<string | null>(null);

  const zones = useMemo(() => timeZoneOptions(), []);
  const currencyOptions = useMemo<ComboOption[]>(() => {
    const codes = new Set([...COMMON_CURRENCIES, ...countries.map((country) => country.currency)]);
    return [...codes].map((code) => ({
      value: code,
      label: `${code} · ${currencySymbol(code).trim()}`,
    }));
  }, [countries]);

  /** country -> state -> cities, so a whole state can go in one click. */
  const areasByCountry = useMemo(() => {
    const map = new Map<string, Map<string, string[]>>();
    for (const area of ownAreas) {
      const states = map.get(area.country) ?? new Map<string, string[]>();
      const cities = states.get(area.state) ?? [];
      cities.push(area.city);
      states.set(area.state, cities);
      map.set(area.country, states);
    }
    return map;
  }, [ownAreas]);

  const update = (index: number, patch: Partial<Draft>) => {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    setDirty(true);
  };

  const addRow = () => {
    setRows((current) => [
      ...current,
      {
        name: "",
        code: "",
        currency: "",
        phone_code: "",
        trunk_prefix: "",
        default_timezone: "",
      },
    ]);
    setDirty(true);
  };

  const save = () => {
    const payload = rows.filter((row) => row.name.trim().length > 0);
    if (payload.length === 0) {
      toast.error("Add a country first");
      return;
    }

    startTransition(async () => {
      const result = await saveCountriesAction(payload);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      setDirty(false);
      toast.success("Countries saved");
    });
  };

  const removeCountry = (index: number) => {
    const row = rows[index];
    if (!row.id) {
      setRows((current) => current.filter((_, i) => i !== index));
      setConfirming(null);
      return;
    }

    startTransition(async () => {
      const result = await deleteCountryAction(row.id as string);
      if (result.error) {
        toast.error(result.error, { duration: 8000 });
        return;
      }
      setRows((current) => current.filter((_, i) => i !== index));
      setConfirming(null);
      toast.success(`${row.name} removed`);
    });
  };

  const removeArea = (area: { country: string; state: string; city?: string }) => {
    startTransition(async () => {
      const result = await deleteAreaAction(area);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(
        area.city ? `${area.city} removed from ${area.state}` : `${area.state} removed`,
      );
    });
  };

  return (
    <section className="card-surface space-y-4 p-4 sm:p-5">
      <header>
        <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">Countries</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Where the business works. A country carries its own currency, dial code and clock — add
          one here, then add its cities under Service areas.
        </p>
      </header>

      <ul className="space-y-3">
        {rows.map((row, index) => {
          const states = [...(areasByCountry.get(row.name) ?? new Map<string, string[]>())];
          return (
            <li key={row.id ?? `new-${index}`} className="rounded-xl border border-border bg-white p-3">
              <div className="grid gap-3">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                  <div className="space-y-1.5">
                    <Label htmlFor={`country-name-${index}`} className="text-xs">
                      Country
                    </Label>
                    <Input
                      id={`country-name-${index}`}
                      value={row.name}
                      onChange={(event) => update(index, { name: event.target.value })}
                      placeholder="Australia"
                      className="h-11 rounded-xl"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`country-code-${index}`} className="text-xs">
                      Code
                    </Label>
                    <Input
                      id={`country-code-${index}`}
                      value={row.code}
                      onChange={(event) => update(index, { code: event.target.value.toUpperCase() })}
                      placeholder="AU"
                      maxLength={2}
                      className="h-11 rounded-xl uppercase"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor={`country-currency-${index}`} className="text-xs">
                      Currency
                    </Label>
                    <ComboField
                      id={`country-currency-${index}`}
                      placeholder="Pick a currency"
                      searchPlaceholder="Search or type a code…"
                      emptyText="No currency found"
                      options={currencyOptions}
                      value={row.currency || null}
                      onSelect={(option) => update(index, { currency: option.value })}
                      onClear={() => update(index, { currency: "" })}
                      onCreate={(name) => update(index, { currency: name.toUpperCase() })}
                      createLabel={(name) => `Use “${name.toUpperCase()}”`}
                      searchable
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`country-dial-${index}`} className="text-xs">
                      Dial code
                    </Label>
                    <Input
                      id={`country-dial-${index}`}
                      value={row.phone_code}
                      onChange={(event) => update(index, { phone_code: event.target.value })}
                      placeholder="+61"
                      inputMode="tel"
                      className="h-11 rounded-xl"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`country-trunk-${index}`} className="text-xs">
                      Local numbers start with
                    </Label>
                    <Input
                      id={`country-trunk-${index}`}
                      value={row.trunk_prefix}
                      onChange={(event) => update(index, { trunk_prefix: event.target.value })}
                      placeholder="0 — leave blank in the US"
                      inputMode="numeric"
                      maxLength={2}
                      className="h-11 rounded-xl"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={`country-zone-${index}`} className="text-xs">
                    Timezone
                  </Label>
                  <ComboField
                    id={`country-zone-${index}`}
                    placeholder="Pick the timezone"
                    searchPlaceholder="Search timezone…"
                    emptyText="No timezone found"
                    options={zones}
                    value={row.default_timezone || null}
                    onSelect={(option) => update(index, { default_timezone: option.value })}
                    onClear={() => update(index, { default_timezone: "" })}
                  />
                  <p className="text-xs text-muted-foreground">
                    A new city in this country starts on this clock. &ldquo;Today&rdquo; and
                    &ldquo;this week&rdquo; are counted there, not where you are.
                  </p>
                </div>

                {states.length > 0 ? (
                  <div className="space-y-3 rounded-xl bg-slate-50 p-3">
                    <p className="text-xs font-medium text-slate-700">Areas you added</p>
                    {states.map(([state, cities]) => (
                      <div key={state} className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-medium text-slate-900">{state}</span>
                          <button
                            type="button"
                            onClick={() => removeArea({ country: row.name, state })}
                            disabled={pending}
                            className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                            aria-label={`Remove ${state} and its cities`}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                        <ul className="flex flex-wrap gap-2">
                          {cities.map((city) => (
                            <li
                              key={city}
                              className="flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-white px-2.5 py-1 text-sm"
                            >
                              <span>{city}</span>
                              <button
                                type="button"
                                onClick={() => removeArea({ country: row.name, state, city })}
                                disabled={pending}
                                className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                                aria-label={`Remove ${city} from ${state}`}
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                    <p className="text-xs text-muted-foreground">
                      Past bookings keep their city — removing one only takes it out of the pickers.
                    </p>
                  </div>
                ) : null}

                <div className="flex items-center justify-end gap-2">
                  {confirming === (row.id ?? `new-${index}`) ? (
                    <>
                      <span className="text-xs text-muted-foreground">
                        Remove {row.name || "this country"} and its cities?
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-10 rounded-xl"
                        onClick={() => setConfirming(null)}
                      >
                        Keep
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        className="h-10 rounded-xl"
                        onClick={() => removeCountry(index)}
                        disabled={pending}
                      >
                        Remove
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-10 gap-2 rounded-xl text-muted-foreground"
                      onClick={() => setConfirming(row.id ?? `new-${index}`)}
                    >
                      <Trash2 className="size-4" />
                      Remove
                    </Button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {rows.length === 0 ? (
        <p className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-muted-foreground">
          <Globe2 className="size-4" aria-hidden />
          No countries yet — add the first one to start taking bookings.
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" className="h-11 gap-2 rounded-xl" onClick={addRow}>
          <Plus className="size-4" />
          Add country
        </Button>
        <Button
          type="button"
          className="h-11 gap-2 rounded-xl"
          onClick={save}
          disabled={pending || !dirty}
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          Save changes
        </Button>
        {dirty ? <span className="text-xs text-muted-foreground">Unsaved changes</span> : null}
      </div>
    </section>
  );
}
