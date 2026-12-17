/** Quick health check of the Supabase schema: npm run db:check */
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const tables = [
  "profiles", "locations", "services", "addons",
  "technicians", "app_settings", "bookings", "booking_activity", "customers",
];

for (const table of tables) {
  // A real select (not head) so PostgREST returns the error code and message.
  const { error } = await supabase.from(table).select("*").limit(1);
  if (error) {
    const state =
      error.code === "42P01" || error.message.includes("schema cache")
        ? "MISSING — run supabase/migrations/0001_init.sql"
        : error.code === "42501"
          ? "exists, but no grant — run supabase/migrations/0002_grants.sql"
          : `${error.code ?? "?"}: ${error.message}`;
    console.log(table.padEnd(18), state);
    continue;
  }
  const { count } = await supabase.from(table).select("*", { count: "exact", head: true });
  console.log(table.padEnd(18), `OK (${count ?? 0} rows)`);
}
