import "server-only";

import { cache } from "react";

import { PAGE_SIZE, type BookingFilters } from "@/lib/bookings/filters";
import type { CustomerMatch } from "@/lib/bookings/helpers";
import { digitsOf } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { BookingRow, CurrencyCode } from "@/types/database";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const getBookingById = cache(async (id: string): Promise<BookingRow | null> => {
  // A mistyped link is a missing page, not a failure: Postgres would reject
  // "abc" as a uuid and the error boundary would cry wolf over a typo.
  if (!UUID.test(id)) return null;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();

  if (error) throw new Error(`Could not load booking: ${error.message}`);
  return data;
});

/** Other jobs on the same day — used by the form's conflict hint. */
export const getBookingsOnDate = cache(
  async (date: string, country?: string): Promise<BookingRow[]> => {
    const supabase = await createClient();
    let query = supabase
      .from("bookings")
      .select("*")
      .eq("booking_date", date)
      .is("deleted_at", null)
      .order("booking_time");

    if (country) query = query.eq("country", country);

    const { data, error } = await query;
    if (error) throw new Error(`Could not load that day: ${error.message}`);
    return data ?? [];
  },
);

/** Money is never mixed: one bucket per currency, always. */
export type CurrencySummary = {
  currency: CurrencyCode;
  count: number;
  booked: number;
  collected: number;
  outstanding: number;
};

/**
 * How many jobs, by state. Counts — unlike money — are safe to add across
 * NZD and USD, and they are what the day is actually run on.
 */
export type JobCounts = {
  pending: number;
  done: number;
  reschedule: number;
  cancelled: number;
  /** Done and still unpaid: the jobs whose money needs chasing. */
  unpaid: number;
};

export type BookingListResult = {
  rows: BookingRow[];
  total: number;
  page: number;
  pageCount: number;
  summaries: CurrencySummary[];
  counts: JobCounts;
};

type BookingsClient = Awaited<ReturnType<typeof createClient>>;

type TotalsRow = Pick<BookingRow, "currency" | "total_amount" | "payment_status" | "job_status">;

/**
 * One place where the filter bar turns into a query, used by the page, the
 * totals and the export so they can never drift apart.
 */
function filtered(
  supabase: BookingsClient,
  select: string,
  filters: BookingFilters,
  options?: { count: "exact" },
) {
  let query = supabase.from("bookings").select(select, options).is("deleted_at", null);

  if (filters.from) query = query.gte("booking_date", filters.from);
  if (filters.to) query = query.lte("booking_date", filters.to);
  if (filters.country) query = query.eq("country", filters.country);
  if (filters.state) query = query.eq("state", filters.state);
  if (filters.city) query = query.eq("city", filters.city);
  if (filters.status.length) query = query.in("job_status", filters.status);
  if (filters.payment) query = query.eq("payment_status", filters.payment);
  if (filters.reason) query = query.eq("cancellation_reason", filters.reason);
  if (filters.technician) query = query.eq("assigned_technician_id", filters.technician);

  if (filters.q) {
    // Strip the characters PostgREST reads as separators inside `or(...)`.
    const needle = filters.q.replace(/[(),*]/g, " ").trim();
    if (needle) {
      query = query.or(
        [
          `customer_name.ilike.*${needle}*`,
          `phone.ilike.*${needle}*`,
          `vehicle.ilike.*${needle}*`,
          `address.ilike.*${needle}*`,
          `city.ilike.*${needle}*`,
        ].join(","),
      );
    }
  }

  return query;
}

export async function listBookings(filters: BookingFilters): Promise<BookingListResult> {
  const supabase = await createClient();

  const from = (filters.page - 1) * PAGE_SIZE;
  const rowsQuery = filtered(supabase, "*", filters, { count: "exact" }).range(
    from,
    from + PAGE_SIZE - 1,
  );

  const sorted =
    filters.sort === "date_desc"
      ? rowsQuery.order("booking_date", { ascending: false }).order("booking_time", {
          ascending: false,
        })
      : filters.sort === "created_desc"
        ? rowsQuery.order("created_at", { ascending: false })
        : filters.sort === "amount_desc"
          ? rowsQuery.order("total_amount", { ascending: false })
          : rowsQuery.order("booking_date").order("booking_time");

  // The summary covers the whole filtered set, not just this page.
  const totalsQuery = filtered(
    supabase,
    "currency,total_amount,payment_status,job_status",
    filters,
  );

  const [rowsResult, totalsResult] = await Promise.all([sorted, totalsQuery]);

  if (rowsResult.error) throw new Error(`Could not load bookings: ${rowsResult.error.message}`);
  if (totalsResult.error) throw new Error(`Could not total bookings: ${totalsResult.error.message}`);

  const buckets = new Map<CurrencyCode, CurrencySummary>();
  const counts: JobCounts = { pending: 0, done: 0, reschedule: 0, cancelled: 0, unpaid: 0 };

  for (const row of (totalsResult.data ?? []) as unknown as TotalsRow[]) {
    const currency = row.currency;
    const bucket = buckets.get(currency) ?? {
      currency,
      count: 0,
      booked: 0,
      collected: 0,
      outstanding: 0,
    };

    const amount = Number(row.total_amount) || 0;
    bucket.count += 1;
    counts[row.job_status] += 1;
    if (row.job_status === "done" && row.payment_status === "unpaid") counts.unpaid += 1;

    // Cancelled jobs are counted but never carry money into the totals.
    if (row.job_status !== "cancelled") {
      bucket.booked += amount;
      if (row.payment_status === "paid") bucket.collected += amount;
      // "Outstanding" means the job is finished and still unpaid.
      if (row.job_status === "done" && row.payment_status === "unpaid") bucket.outstanding += amount;
    }

    buckets.set(currency, bucket);
  }

  const total = rowsResult.count ?? 0;

  return {
    rows: (rowsResult.data ?? []) as unknown as BookingRow[],
    total,
    page: filters.page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    summaries: [...buckets.values()].sort((a, b) => a.currency.localeCompare(b.currency)),
    counts,
  };
}

/** Every row matching the filters, for "Copy day plan" and CSV export. */
export async function listAllBookings(filters: BookingFilters): Promise<BookingRow[]> {
  const supabase = await createClient();
  const { data, error } = await filtered(supabase, "*", filters)
    .order("booking_date")
    .order("booking_time")
    .limit(2000);

  if (error) throw new Error(`Could not load bookings: ${error.message}`);
  return (data ?? []) as unknown as BookingRow[];
}

export type ActivityEntry = {
  id: string;
  action: string;
  changes: Record<string, { from: unknown; to: unknown }> | null;
  actor_name: string | null;
  created_at: string;
};

/** Activity log for one booking, newest first, with the actor's display name. */
export async function getBookingActivity(bookingId: string): Promise<ActivityEntry[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("booking_activity")
    .select("id,action,changes,actor_id,created_at")
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Could not load the history: ${error.message}`);

  const actorIds = [...new Set((data ?? []).map((row) => row.actor_id).filter(Boolean))];
  const names = new Map<string, string>();

  if (actorIds.length) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id,display_name")
      .in("id", actorIds as string[]);

    for (const profile of profiles ?? []) names.set(profile.id, profile.display_name);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    action: row.action,
    changes: row.changes as ActivityEntry["changes"],
    actor_name: row.actor_id ? (names.get(row.actor_id) ?? null) : null,
    created_at: row.created_at,
  }));
}

/**
 * The last booking made under this phone number.
 *
 * Phones are stored exactly as they were typed ("027 524 8512", "+1 432-553-0292"),
 * so a SQL `like` would miss as often as it hits. The match is done on digits
 * here instead: at this size (a few hundred jobs a year) one indexed read of
 * the recent rows is cheaper than teaching Postgres to normalise phone text.
 */
export async function findCustomerByPhone(phone: string): Promise<CustomerMatch | null> {
  const digits = digitsOf(phone);
  if (digits.length < 7) return null;
  const tail = digits.slice(-8);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(
      "id, customer_name, phone, address, city, state, country, postcode, vehicle, service_name, service_price, booking_date",
    )
    .is("deleted_at", null)
    .order("booking_date", { ascending: false })
    .limit(500);

  if (error) throw new Error(`Could not look that number up: ${error.message}`);

  const matches = (data ?? []).filter((row) => digitsOf(row.phone).endsWith(tail));
  const latest = matches[0];
  if (!latest) return null;

  return {
    customer_name: latest.customer_name,
    phone: latest.phone,
    address: latest.address,
    city: latest.city,
    state: latest.state,
    country: latest.country,
    postcode: latest.postcode,
    vehicle: latest.vehicle,
    service_name: latest.service_name,
    service_price: Number(latest.service_price),
    bookings: matches.length,
    last_booking_id: latest.id,
    last_booking_date: latest.booking_date,
  };
}
