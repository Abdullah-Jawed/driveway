"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type LocationResult = { ok?: boolean; error?: string };

function revalidateLocations() {
  revalidatePath("/settings");
  revalidatePath("/bookings");
  revalidatePath("/bookings/new");
  revalidatePath("/calendar");
  revalidatePath("/");
}

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Keeps the pinned service areas honest: a city that no longer exists would
 * otherwise stay at the top of every picker with nothing behind it.
 */
async function pruneServiceAreas(
  supabase: Client,
  drop: (area: { country: string; state: string; city: string }) => boolean,
) {
  const { data } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "service_areas")
    .maybeSingle();

  if (!Array.isArray(data?.value)) return;
  const areas = data.value as { country: string; state: string; city: string }[];
  const kept = areas.filter((area) => !drop(area));
  if (kept.length === areas.length) return;

  await supabase
    .from("app_settings")
    .upsert({ key: "service_areas", value: kept }, { onConflict: "key" });
}

/** A zone the running platform actually knows — anything else breaks "today". */
function isTimeZone(zone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/* Countries                                                                  */
/* -------------------------------------------------------------------------- */

const countrySchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, "Country name is required").max(60),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Use the two-letter code, like AU")
    .optional()
    .or(z.literal("")),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use the three-letter currency code, like AUD"),
  phone_code: z
    .string()
    .trim()
    .regex(/^\+[0-9]{1,4}$/, "Use the dial code with a plus, like +61"),
  trunk_prefix: z
    .string()
    .trim()
    .regex(/^[0-9]{0,2}$/, "A trunk prefix is one or two digits, usually 0")
    .optional()
    .or(z.literal("")),
  default_timezone: z
    .string()
    .trim()
    .min(3, "Pick the country's timezone")
    .refine(isTimeZone, "That is not a timezone this app knows"),
});

export type CountryInput = z.input<typeof countrySchema>;

/**
 * Adds a country or edits one. A country is what tells the app which currency
 * a booking is priced in, how its phone numbers dial and what day it is there
 * — so this is all it takes to start working somewhere new.
 */
export async function saveCountriesAction(rows: CountryInput[]): Promise<LocationResult> {
  await requireUser();

  const parsed = z.array(countrySchema).min(1).max(40).safeParse(rows);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Those values do not look right." };
  }

  const names = new Set<string>();
  for (const row of parsed.data) {
    const key = row.name.toLowerCase();
    if (names.has(key)) return { error: `"${row.name}" is in the list twice.` };
    names.add(key);
  }

  const supabase = await createClient();

  for (const [index, row] of parsed.data.entries()) {
    const payload = {
      name: row.name,
      code: row.code ? row.code : null,
      currency: row.currency,
      phone_code: row.phone_code,
      trunk_prefix: row.trunk_prefix ? row.trunk_prefix : null,
      default_timezone: row.default_timezone,
      sort_order: index,
    };

    const { error } = row.id
      ? await supabase.from("countries").update(payload).eq("id", row.id)
      : await supabase.from("countries").insert(payload);

    if (error) {
      if (error.code === "23505") return { error: `${row.name} is already on the list.` };
      return { error: error.message };
    }
  }

  revalidateLocations();
  return { ok: true };
}

/**
 * Removes a country, with its states and cities. Refused while bookings still
 * name it: those rows keep their own currency, but the country is what the
 * database reads to price a new or edited booking, so it has to stay.
 */
export async function deleteCountryAction(id: string): Promise<LocationResult> {
  await requireUser();

  const supabase = await createClient();
  const { data: country, error: readError } = await supabase
    .from("countries")
    .select("name")
    .eq("id", id)
    .maybeSingle();

  if (readError) return { error: readError.message };
  if (!country) return { error: "That country is already gone." };

  const { count, error: countError } = await supabase
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("country", country.name)
    .is("deleted_at", null);

  if (countError) return { error: countError.message };
  if (count && count > 0) {
    return {
      error: `${country.name} has ${count} booking${count === 1 ? "" : "s"}. Countries with bookings stay, so their prices keep reading right.`,
    };
  }

  const { error: areaError } = await supabase
    .from("locations")
    .delete()
    .eq("country", country.name);
  if (areaError) return { error: areaError.message };

  await pruneServiceAreas(supabase, (area) => area.country === country.name);

  const { error } = await supabase.from("countries").delete().eq("id", id);
  if (error) return { error: error.message };

  revalidateLocations();
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/* States and cities                                                          */
/* -------------------------------------------------------------------------- */

const newCitySchema = z.object({
  country: z.string().min(1),
  state: z.string().min(1).max(80),
  city: z.string().min(2).max(80),
});

/**
 * Adds a city, and with it a state if that state is new: a state cannot exist
 * on its own here, it is simply where a city sits. The clock comes from a
 * sibling city where there is one, so "today" keeps matching the state, and
 * otherwise from the country's own default.
 */
export async function createCustomCityAction(input: {
  country: string;
  state: string;
  city: string;
}): Promise<{ error?: string }> {
  await requireUser();

  const parsed = newCitySchema.safeParse({
    country: input.country.trim(),
    state: input.state.trim().replace(/\s+/g, " "),
    city: input.city.trim().replace(/\s+/g, " "),
  });
  if (!parsed.success) return { error: "That city name does not look right." };

  const supabase = await createClient();

  const [{ data: sibling }, { data: country }] = await Promise.all([
    supabase
      .from("locations")
      .select("timezone, country_code, state_code")
      .eq("country", parsed.data.country)
      .eq("state", parsed.data.state)
      .limit(1)
      .maybeSingle(),
    supabase
      .from("countries")
      .select("code, default_timezone")
      .eq("name", parsed.data.country)
      .maybeSingle(),
  ]);

  const timezone = sibling?.timezone ?? country?.default_timezone;
  if (!timezone) {
    return { error: `Add ${parsed.data.country} under Countries first, with its timezone.` };
  }

  const { error } = await supabase.from("locations").insert({
    country: parsed.data.country,
    country_code: sibling?.country_code ?? country?.code ?? null,
    state: parsed.data.state,
    state_code: sibling?.state_code ?? null,
    city: parsed.data.city,
    timezone,
    is_custom: true,
  });

  if (error) {
    if (error.code === "23505") return { error: "That city is already in the list." };
    return { error: error.message };
  }

  revalidateLocations();
  return {};
}

const areaSchema = z.object({
  country: z.string().trim().min(1),
  state: z.string().trim().min(1),
  /** Left out to remove the whole state. */
  city: z.string().trim().min(1).optional(),
});

/**
 * Takes a city — or a whole state — out of the pickers. Past bookings keep the
 * place they were booked in: they store the names as text, which is why a typo
 * can be cleaned up here without rewriting any history.
 */
export async function deleteAreaAction(input: {
  country: string;
  state: string;
  city?: string;
}): Promise<LocationResult> {
  await requireUser();

  const parsed = areaSchema.safeParse(input);
  if (!parsed.success) return { error: "That area does not look right." };

  const supabase = await createClient();
  let query = supabase
    .from("locations")
    .delete()
    .eq("country", parsed.data.country)
    .eq("state", parsed.data.state);

  if (parsed.data.city) query = query.eq("city", parsed.data.city);

  const { error } = await query;
  if (error) return { error: error.message };

  await pruneServiceAreas(
    supabase,
    (area) =>
      area.country === parsed.data.country &&
      area.state === parsed.data.state &&
      (!parsed.data.city || area.city === parsed.data.city),
  );

  revalidateLocations();
  return { ok: true };
}
