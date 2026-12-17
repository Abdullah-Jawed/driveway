/**
 * Applies the seed data straight to Supabase with the service role key —
 * same data as supabase/seed.sql, no SQL Editor needed.
 *
 *   npm run seed:apply
 *
 * Idempotent: locations are upserted on (country, state, city); services,
 * add-ons and settings are only inserted if missing, so prices you edit in
 * Settings are never overwritten.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (.env.local).");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const data = JSON.parse(fs.readFileSync(path.join(root, "supabase/data/locations.json"), "utf8"));

const locations = [];
const seen = new Set();
for (const country of data.countries) {
  for (const state of country.states) {
    const stateTimezone = state.timezone ?? country.timezone;
    for (const city of state.cities) {
      const name = typeof city === "string" ? city : city.name;
      const timezone = typeof city === "string" ? stateTimezone : (city.timezone ?? stateTimezone);
      const key = `${country.name}|${state.name}|${name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      locations.push({
        country: country.name,
        country_code: country.code ?? null,
        state: state.name,
        state_code: state.code ?? null,
        city: name,
        timezone,
        is_custom: false,
      });
    }
  }
}

const fail = (label, error) => {
  console.error(`\n${label} failed: ${error.message}`);
  if (error.message?.includes("schema cache") || error.code === "42P01") {
    console.error(
      "The tables do not exist yet. Run supabase/migrations/0001_init.sql in the Supabase SQL Editor first.",
    );
  }
  process.exit(1);
};

const CHUNK = 200;
let written = 0;
for (let i = 0; i < locations.length; i += CHUNK) {
  const chunk = locations.slice(i, i + CHUNK);
  const { error } = await supabase
    .from("locations")
    .upsert(chunk, { onConflict: "country,state,city" });
  if (error) fail("locations", error);
  written += chunk.length;
  process.stdout.write(`\rlocations: ${written}/${locations.length}`);
}
console.log("");

const { error: serviceError } = await supabase
  .from("services")
  .upsert(
    [{ name: "Interior + Exterior", default_price_nzd: 230, default_price_usd: 230, sort_order: 1 }],
    { onConflict: "name", ignoreDuplicates: true },
  );
if (serviceError) fail("services", serviceError);
console.log("services: 1 (Interior + Exterior, NZD 230 / USD 230)");

const { error: addonError } = await supabase.from("addons").upsert(
  [
    { name: "Seats shampoo", price_nzd: 0, price_usd: 0, sort_order: 1 },
    { name: "Carpet shampoo", price_nzd: 0, price_usd: 0, sort_order: 2 },
  ],
  { onConflict: "name", ignoreDuplicates: true },
);
if (addonError) fail("addons", addonError);
console.log("add-ons: 2 (price typed per booking)");

const { error: settingsError } = await supabase.from("app_settings").upsert(
  [
    { key: "default_event_duration_minutes", value: 180 },
    { key: "unpaid_reminder_days", value: 3 },
    { key: "slot_conflict_window_minutes", value: 120 },
  ],
  { onConflict: "key", ignoreDuplicates: true },
);
if (settingsError) fail("app_settings", settingsError);
console.log("app settings: 3");

const counts = {};
for (const table of ["locations", "services", "addons", "app_settings", "bookings"]) {
  const { count, error } = await supabase.from(table).select("*", { count: "exact", head: true });
  counts[table] = error ? `error: ${error.message}` : count;
}
console.log("\nRow counts:", counts);
console.log("Seed complete.");
