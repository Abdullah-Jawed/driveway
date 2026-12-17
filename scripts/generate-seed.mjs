// Generates supabase/seed.sql from supabase/data/locations.json.
// Run with: npm run seed:generate
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(fs.readFileSync(path.join(root, "supabase/data/locations.json"), "utf8"));

const q = (value) =>
  value === null || value === undefined ? "null" : `'${String(value).replace(/'/g, "''")}'`;

const rows = [];
const seen = new Set();

for (const country of data.countries) {
  for (const state of country.states) {
    const stateTimezone = state.timezone ?? country.timezone;
    for (const city of state.cities) {
      const name = typeof city === "string" ? city : city.name;
      const timezone = typeof city === "string" ? stateTimezone : (city.timezone ?? stateTimezone);
      const key = `${country.name}|${state.name}|${name}`;
      if (seen.has(key)) continue; // the source list may repeat a city
      seen.add(key);
      rows.push(
        `  (${q(country.name)}, ${q(country.code)}, ${q(state.name)}, ${q(state.code ?? null)}, ${q(name)}, ${q(timezone)})`,
      );
    }
  }
}

const sql = `-- ===========================================================================
-- Driveway Detail — seed data
-- GENERATED FILE: edit supabase/data/locations.json and run \`npm run seed:generate\`.
-- Idempotent: running it again updates timezones/codes instead of duplicating.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- locations (${rows.length} cities / towns)
-- ---------------------------------------------------------------------------
insert into public.locations (country, country_code, state, state_code, city, timezone)
values
${rows.join(",\n")}
on conflict (country, state, city) do update
  set timezone = excluded.timezone,
      country_code = excluded.country_code,
      state_code = excluded.state_code;

-- ---------------------------------------------------------------------------
-- services — default price is editable on every booking
-- ---------------------------------------------------------------------------
insert into public.services (name, default_price_nzd, default_price_usd, sort_order)
values ('Interior + Exterior', 230, 230, 1)
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- add-ons — price is typed per booking, so the defaults stay at 0
-- ---------------------------------------------------------------------------
insert into public.addons (name, price_nzd, price_usd, sort_order)
values
  ('Seats shampoo', 0, 0, 1),
  ('Carpet shampoo', 0, 0, 2)
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- app settings
-- ---------------------------------------------------------------------------
insert into public.app_settings (key, value)
values
  ('default_event_duration_minutes', '180'::jsonb),   -- calendar block length
  ('unpaid_reminder_days', '3'::jsonb),               -- "done but unpaid for N days"
  ('slot_conflict_window_minutes', '120'::jsonb)      -- soft warning window in the form
on conflict (key) do nothing;

-- Keep the booking number sequence ahead of anything already imported.
select setval(
  'public.bookings_booking_number_seq',
  greatest(coalesce((select max(booking_number) from public.bookings), 0), 1),
  true
);
`;

fs.writeFileSync(path.join(root, "supabase/seed.sql"), sql);
console.log(`supabase/seed.sql written — ${rows.length} locations`);
