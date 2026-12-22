import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import { registerDialInfo } from "@/lib/format";
import { FALLBACK_COUNTRIES, type Country } from "@/lib/countries";
import type { CountryRow } from "@/types/database";

export type { Country };

function toCountry(row: CountryRow): Country {
  return {
    name: row.name,
    code: row.code,
    currency: row.currency,
    phoneCode: row.phone_code,
    trunkPrefix: row.trunk_prefix,
    timeZone: row.default_timezone,
  };
}

export const getCountries = cache(async (): Promise<Country[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("countries")
    .select("*")
    .order("sort_order")
    .order("name");

  const countries = error || !data?.length ? FALLBACK_COUNTRIES : data.map(toCountry);

  // Server-side phone formatting reads this registry, and reading the
  // countries is the one thing every page that shows a phone number does.
  registerDialInfo(countries);
  return countries;
});

/**
 * The full rows, for the settings editor. Empty rather than an error when the
 * table is not there yet, so Settings still opens on a database that has not
 * had migration 0003 run.
 */
export const getCountryRows = cache(async (): Promise<CountryRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("countries")
    .select("*")
    .order("sort_order")
    .order("name");

  if (error) return [];
  return data ?? [];
});
