"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { createCustomCityAction } from "@/lib/actions/locations";
import { ComboField, type ComboOption } from "@/components/ui/combo-field";
import { Label } from "@/components/ui/label";
import type { LocationTree, ServiceArea } from "@/lib/queries/locations";
import { cn } from "@/lib/utils";

export type LocationValue = {
  country: string;
  state: string;
  city: string;
};

type CityEntry = {
  country: string;
  countryCode: string | null;
  state: string;
  stateCode: string | null;
  city: string;
  timezone: string;
};

const key = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join("|");

export function LocationPicker({
  tree,
  serviceAreas,
  value,
  onChange,
  idPrefix = "location",
  layout = "grid",
  showLabels = true,
}: {
  tree: LocationTree;
  serviceAreas: ServiceArea[];
  value: LocationValue;
  onChange: (value: LocationValue) => void;
  idPrefix?: string;
  layout?: "grid" | "stack";
  showLabels?: boolean;
}) {
  const [, startTransition] = useTransition();
  // A state has no row of its own — it exists because a city sits in it. So a
  // state typed here is held locally until its first city is saved, which is
  // what makes a brand-new country usable: Australia -> Victoria -> Geelong.
  const [draftStates, setDraftStates] = useState<string[]>([]);
  // Cities saved in this session. The tree comes from the server, so without
  // these a city you just added would sit in the field unnamed until the next
  // page load — looking for all the world as though nothing had happened.
  const [addedCities, setAddedCities] = useState<CityEntry[]>([]);

  /** Flat list of every city with its parents — the index behind all three fields. */
  const cities = useMemo<CityEntry[]>(() => {
    const out: CityEntry[] = [];
    const seen = new Set<string>();
    for (const country of tree.countries) {
      for (const state of country.states) {
        for (const city of state.cities) {
          seen.add(key(country.name, state.name, city.name));
          out.push({
            country: country.name,
            countryCode: country.code,
            state: state.name,
            stateCode: state.code,
            city: city.name,
            timezone: city.timezone,
          });
        }
      }
    }
    for (const entry of addedCities) {
      if (!seen.has(key(entry.country, entry.state, entry.city))) out.push(entry);
    }
    return out;
  }, [tree, addedCities]);

  const pinnedKeys = useMemo(
    () => new Set(serviceAreas.map((area) => key(area.country, area.state, area.city))),
    [serviceAreas],
  );
  const pinnedStates = useMemo(
    () => new Set(serviceAreas.map((area) => key(area.country, area.state))),
    [serviceAreas],
  );
  const pinnedCountries = useMemo(
    () => new Set(serviceAreas.map((area) => area.country)),
    [serviceAreas],
  );

  /** City names that exist in more than one state, so we can disambiguate. */
  const duplicateCityNames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of cities) {
      counts.set(entry.city, (counts.get(entry.city) ?? 0) + 1);
    }
    return new Set([...counts.entries()].filter(([, n]) => n > 1).map(([name]) => name));
  }, [cities]);

  const countryOptions: ComboOption[] = useMemo(
    () =>
      tree.countries.map((country) => ({
        value: country.name,
        label: country.name,
        pinned: pinnedCountries.has(country.name),
      })),
    [tree, pinnedCountries],
  );

  const stateOptions: ComboOption[] = useMemo(() => {
    const options: ComboOption[] = [];
    const seen = new Set<string>();
    for (const country of tree.countries) {
      if (value.country && country.name !== value.country) continue;
      for (const state of country.states) {
        const id = key(country.name, state.name);
        seen.add(id);
        options.push({
          value: id,
          label: state.code ? `${state.name} (${state.code})` : state.name,
          hint: value.country ? undefined : country.code ?? country.name,
          pinned: pinnedStates.has(id),
        });
      }
    }
    // States typed in this session, still waiting for their first city.
    for (const id of draftStates) {
      const [country, state] = id.split("|");
      if (seen.has(id)) continue;
      if (value.country && country !== value.country) continue;
      options.push({ value: id, label: state, pinned: true });
    }
    return options;
  }, [tree, value.country, pinnedStates, draftStates]);

  const cityOptions: ComboOption[] = useMemo(
    () =>
      cities
        .filter((entry) => {
          if (value.country && entry.country !== value.country) return false;
          if (value.state && entry.state !== value.state) return false;
          return true;
        })
        .map((entry) => ({
          value: key(entry.country, entry.state, entry.city),
          label: entry.city,
          // "Springfield, MO" when the name is ambiguous.
          hint:
            !value.state && duplicateCityNames.has(entry.city)
              ? entry.stateCode ?? entry.state
              : undefined,
          pinned: pinnedKeys.has(key(entry.country, entry.state, entry.city)),
        })),
    [cities, value.country, value.state, duplicateCityNames, pinnedKeys],
  );

  /* ---- selection handlers: parents fill downward, children fill upward ---- */

  const selectCountry = (option: ComboOption) => {
    const country = option.value;
    if (country === value.country) return;
    // Changing the parent clears children that no longer belong to it.
    onChange({ country, state: "", city: "" });
  };

  const selectState = (option: ComboOption) => {
    const [country, state] = option.value.split("|");
    const cityStillValid =
      value.city && cities.some((e) => e.country === country && e.state === state && e.city === value.city);
    onChange({ country, state, city: cityStillValid ? value.city : "" });
  };

  const selectCity = (option: ComboOption) => {
    const [country, state, city] = option.value.split("|");
    onChange({ country, state, city });
  };

  const addState = (name: string) => {
    if (!value.country) {
      toast.error("Pick the country first, then add the state.");
      return;
    }
    const state = name.trim().replace(/\s+/g, " ");
    if (!state) return;

    setDraftStates((current) => [...new Set([...current, key(value.country, state)])]);
    onChange({ country: value.country, state, city: "" });
    toast.info(`Now add the first city in ${state}`);
  };

  const addCity = (name: string) => {
    if (!value.country || !value.state) {
      toast.error("Pick the country and state first, then add the city.");
      return;
    }
    const country = value.country;
    const state = value.state;

    startTransition(async () => {
      const result = await createCustomCityAction({ country, state, city: name });
      if (result.error) {
        toast.error(result.error);
        return;
      }
      setAddedCities((current) => [
        ...current,
        { country, countryCode: null, state, stateCode: null, city: name, timezone: "" },
      ]);
      onChange({ country, state, city: name });
      toast.success(`${name} added to ${state}`);
    });
  };

  const fieldClass = layout === "grid" ? "grid gap-4 sm:grid-cols-3" : "space-y-4";

  return (
    <div className={fieldClass}>
      <div className="space-y-2">
        {showLabels ? <Label htmlFor={`${idPrefix}-country`}>Country</Label> : null}
        <ComboField
          id={`${idPrefix}-country`}
          placeholder="Select country"
          searchPlaceholder="Search country…"
          emptyText="No country found"
          options={countryOptions}
          value={value.country || null}
          onSelect={selectCountry}
          onClear={() => onChange({ country: "", state: "", city: "" })}
        />
      </div>

      <div className="space-y-2">
        {showLabels ? <Label htmlFor={`${idPrefix}-state`}>State / Region</Label> : null}
        <ComboField
          id={`${idPrefix}-state`}
          placeholder="Select state"
          searchPlaceholder="Search state…"
          emptyText="No state found"
          options={stateOptions}
          value={value.state ? key(value.country, value.state) : null}
          onSelect={selectState}
          onClear={() => onChange({ ...value, state: "", city: "" })}
          onCreate={addState}
          createLabel={(name) => `Add “${name}” to ${value.country || "this country"}`}
        />
      </div>

      <div className={cn("space-y-2")}>
        {showLabels ? <Label htmlFor={`${idPrefix}-city`}>City</Label> : null}
        <ComboField
          id={`${idPrefix}-city`}
          placeholder="Select city"
          searchPlaceholder="Search city…"
          emptyText="No city found"
          options={cityOptions}
          value={value.city ? key(value.country, value.state, value.city) : null}
          onSelect={selectCity}
          onClear={() => onChange({ ...value, city: "" })}
          onCreate={addCity}
          createLabel={(name) => `Add “${name}” to ${value.state || "this state"}`}
        />
      </div>
    </div>
  );
}
