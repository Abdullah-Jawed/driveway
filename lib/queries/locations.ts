import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { LocationRow } from "@/types/database";

export type ServiceArea = { country: string; state: string; city: string };

/** Compact shape sent to the client pickers (~2x smaller than the raw rows). */
export type LocationTree = {
  countries: {
    name: string;
    code: string | null;
    states: {
      name: string;
      code: string | null;
      cities: { name: string; timezone: string }[];
    }[];
  }[];
};

export const getLocations = cache(async (): Promise<LocationRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("locations")
    .select("*")
    .order("country")
    .order("state")
    .order("city");

  if (error) throw new Error(`Could not load locations: ${error.message}`);
  return data ?? [];
});

export const getLocationTree = cache(async (): Promise<LocationTree> => {
  const rows = await getLocations();
  const countries = new Map<string, LocationTree["countries"][number]>();

  for (const row of rows) {
    let country = countries.get(row.country);
    if (!country) {
      country = { name: row.country, code: row.country_code, states: [] };
      countries.set(row.country, country);
    }
    let state = country.states.find((s) => s.name === row.state);
    if (!state) {
      state = { name: row.state, code: row.state_code, cities: [] };
      country.states.push(state);
    }
    state.cities.push({ name: row.city, timezone: row.timezone });
  }

  return { countries: [...countries.values()] };
});

/**
 * The handful of places we actually work in. Pinned in app_settings and
 * topped up with anywhere we have taken a booking, so the dropdowns put the
 * real service areas first and keep the full catalogue one search away.
 */
export const getServiceAreas = cache(async (): Promise<ServiceArea[]> => {
  const supabase = await createClient();

  const [{ data: setting }, { data: booked }] = await Promise.all([
    supabase.from("app_settings").select("value").eq("key", "service_areas").maybeSingle(),
    supabase.from("bookings").select("country, state, city").is("deleted_at", null).limit(2000),
  ]);

  const areas: ServiceArea[] = [];
  const seen = new Set<string>();
  const push = (area: ServiceArea) => {
    const key = `${area.country}|${area.state}|${area.city}`;
    if (seen.has(key)) return;
    seen.add(key);
    areas.push(area);
  };

  if (Array.isArray(setting?.value)) {
    for (const entry of setting.value as ServiceArea[]) {
      if (entry?.country && entry?.state && entry?.city) push(entry);
    }
  }
  for (const booking of booked ?? []) push(booking as ServiceArea);

  return areas;
});

/** Timezone of a city, falling back to the country default. */
export function timezoneFor(tree: LocationTree, country: string, city?: string | null) {
  const countryNode = tree.countries.find((c) => c.name === country);
  if (!countryNode) return "Pacific/Auckland";
  if (city) {
    for (const state of countryNode.states) {
      const match = state.cities.find((c) => c.name === city);
      if (match) return match.timezone;
    }
  }
  return countryNode.states[0]?.cities[0]?.timezone ?? "Pacific/Auckland";
}
