import "server-only";

import { cache } from "react";

import { getLocationTree, timezoneFor } from "@/lib/queries/locations";
import { getCountries } from "@/lib/queries/countries";
import { findCountry } from "@/lib/countries";
import { createClient } from "@/lib/supabase/server";
import { addDaysToDateString, parseLocalDate, todayInTimezone, toDateString } from "@/lib/format";
import type { BookingRow, CurrencyCode, JobStatus } from "@/types/database";

/** The columns every dashboard panel needs — nothing heavier is fetched. */
export type BookingLite = Pick<
  BookingRow,
  | "id"
  | "booking_number"
  | "booking_date"
  | "booking_time"
  | "customer_name"
  | "phone"
  | "address"
  | "postcode"
  | "city"
  | "country"
  | "currency"
  | "vehicle"
  | "service_name"
  | "addons"
  | "total_amount"
  | "job_status"
  | "cancellation_reason"
  | "payment_status"
>;

const COLUMNS =
  "id,booking_number,booking_date,booking_time,customer_name,phone,address,postcode,city,country,currency,vehicle,service_name,addons,total_amount,job_status,cancellation_reason,payment_status";

export type MonthPoint = {
  month: string; // "2026-12"
  label: string; // "Dec" — "Jan 27" when the year turns
  booked: number;
  collected: number;
  jobs: number;
};

export type CountrySummary = {
  country: string;
  currency: CurrencyCode;
  timeZone: string;
  /** Today *there* — Texas is still on yesterday while New Zealand is ahead. */
  today: string;
  /** Tomorrow *there*: the day the technician is reminded about tonight. */
  tomorrow: string;
  weekStart: string;
  weekEnd: string;
  jobs: number;
  booked: number;
  collected: number;
  outstanding: number;
  upcoming: number;
  counts: Record<JobStatus, number>;
  cancelledByTechnician: number;
  todayJobs: BookingLite[];
  tomorrowJobs: BookingLite[];
  weekJobs: number;
  weekDone: number;
  weekLeft: number;
  weekBooked: number;
  /** Jobs done and still unpaid — the count behind `outstanding`. */
  outstandingJobs: number;
  months: MonthPoint[];
  cities: { city: string; jobs: number }[];
};

export type DashboardData = {
  countries: CountrySummary[];
  /** Jobs waiting for a new date — the brief asks for their own list. */
  reschedule: BookingLite[];
  /** Done and still unpaid: the money to chase. */
  outstanding: BookingLite[];
  totalJobs: number;
};

/** Monday-first week around a "yyyy-MM-dd" day, as date strings. */
function weekRange(date: string): { start: string; end: string } {
  const day = parseLocalDate(date);
  const offset = (day.getDay() + 6) % 7; // Monday = 0
  const start = toDateString(new Date(day.getFullYear(), day.getMonth(), day.getDate() - offset));
  return { start, end: addDaysToDateString(start, 6) };
}

/** The last six months, oldest first, as "yyyy-MM" keys with short labels. */
function lastSixMonths(today: string): { month: string; label: string }[] {
  const [year, month] = today.split("-").map(Number);
  const out: { month: string; label: string }[] = [];

  for (let back = 5; back >= 0; back -= 1) {
    const d = new Date(year, month - 1 - back, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const short = d.toLocaleDateString("en-NZ", { month: "short" });
    // The year is only worth the space when it changes.
    out.push({ month: key, label: d.getMonth() === 0 ? `${short} ${String(d.getFullYear()).slice(2)}` : short });
  }

  return out;
}

function emptyCounts(): Record<JobStatus, number> {
  return { pending: 0, done: 0, reschedule: 0, cancelled: 0 };
}

export const getDashboardData = cache(async (): Promise<DashboardData> => {
  const supabase = await createClient();
  const tree = await getLocationTree();

  // Every live booking, lean columns only. A detailing business books in the
  // hundreds a year, so this stays small; the cap is a safety net, not a page.
  const { data, error } = await supabase
    .from("bookings")
    .select(COLUMNS)
    .is("deleted_at", null)
    .order("booking_date", { ascending: false })
    .order("booking_time", { ascending: false })
    .limit(5000);

  if (error) throw new Error(`Could not load the dashboard: ${error.message}`);
  const rows = (data ?? []) as unknown as BookingLite[];

  // Every country we have taken a booking in, in the order Settings lists
  // them — the busiest side of the business first — with anything unlisted
  // after it. A configured country with no bookings yet is left out rather
  // than shown as a block of zeroes.
  const configured = await getCountries();
  const order = new Map(configured.map((country, index) => [country.name, index]));
  const countries = [...new Set(rows.map((row) => row.country))].sort((a, b) => {
    const left = order.get(a) ?? Number.MAX_SAFE_INTEGER;
    const right = order.get(b) ?? Number.MAX_SAFE_INTEGER;
    return left === right ? a.localeCompare(b) : left - right;
  });
  if (countries.length === 0 && configured[0]) countries.push(configured[0].name);

  // The timezone comes from the city we actually work in, not from the
  // country's first alphabetical city: "USA" alone would resolve to Alabama,
  // and a future service area in another zone would quietly read wrong.
  const busiestCity = new Map<string, string>();
  for (const country of countries) {
    const counts = new Map<string, number>();
    for (const row of rows) {
      if (row.country === country) counts.set(row.city, (counts.get(row.city) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top) busiestCity.set(country, top[0]);
  }

  const summaries: CountrySummary[] = countries.map((country) => {
    const timeZone = timezoneFor(tree, country, busiestCity.get(country), configured);
    const today = todayInTimezone(timeZone);
    const tomorrow = addDaysToDateString(today, 1);
    const { start: weekStart, end: weekEnd } = weekRange(today);
    const months = lastSixMonths(today).map((entry) => ({
      ...entry,
      booked: 0,
      collected: 0,
      jobs: 0,
    }));
    const monthIndex = new Map(months.map((point, index) => [point.month, index]));
    const cityJobs = new Map<string, number>();

    const summary: CountrySummary = {
      country,
      // Off the bookings themselves where there are any: the currency is
      // frozen on the row, so history reads back exactly as it was filed.
      currency:
        rows.find((row) => row.country === country)?.currency ??
        findCountry(configured, country)?.currency ??
        "",
      timeZone,
      today,
      tomorrow,
      weekStart,
      weekEnd,
      jobs: 0,
      booked: 0,
      collected: 0,
      outstanding: 0,
      upcoming: 0,
      counts: emptyCounts(),
      cancelledByTechnician: 0,
      todayJobs: [],
      tomorrowJobs: [],
      weekJobs: 0,
      weekDone: 0,
      weekLeft: 0,
      weekBooked: 0,
      outstandingJobs: 0,
      months,
      cities: [],
    };

    for (const row of rows) {
      if (row.country !== country) continue;

      const amount = Number(row.total_amount) || 0;
      summary.jobs += 1;
      summary.counts[row.job_status] += 1;
      if (row.cancellation_reason === "cancelled_by_technician") summary.cancelledByTechnician += 1;

      // A cancelled job never carries money into any total.
      if (row.job_status !== "cancelled") {
        summary.booked += amount;
        if (row.payment_status === "paid") summary.collected += amount;
        if (row.job_status === "done" && row.payment_status === "unpaid") {
          summary.outstanding += amount;
          summary.outstandingJobs += 1;
        }
        // "Upcoming" is the sheet's own meaning: still to be done.
        if (row.job_status === "pending") summary.upcoming += amount;

        cityJobs.set(row.city, (cityJobs.get(row.city) ?? 0) + 1);

        const index = monthIndex.get(row.booking_date.slice(0, 7));
        if (index !== undefined) {
          months[index].booked += amount;
          months[index].jobs += 1;
          if (row.payment_status === "paid") months[index].collected += amount;
        }
      }

      if (row.booking_date === today) summary.todayJobs.push(row);
      if (row.booking_date === tomorrow) summary.tomorrowJobs.push(row);
      if (row.booking_date >= weekStart && row.booking_date <= weekEnd && row.job_status !== "cancelled") {
        summary.weekJobs += 1;
        summary.weekBooked += amount;
        if (row.job_status === "done") summary.weekDone += 1;
        else summary.weekLeft += 1;
      }
    }

    summary.todayJobs.sort((a, b) => a.booking_time.localeCompare(b.booking_time));
    summary.tomorrowJobs.sort((a, b) => a.booking_time.localeCompare(b.booking_time));
    summary.cities = [...cityJobs.entries()]
      .map(([city, jobs]) => ({ city, jobs }))
      .sort((a, b) => b.jobs - a.jobs);

    return summary;
  });

  const reschedule = rows
    .filter((row) => row.job_status === "reschedule")
    .sort((a, b) => a.booking_date.localeCompare(b.booking_date));

  const outstanding = rows
    .filter((row) => row.job_status === "done" && row.payment_status === "unpaid")
    .sort((a, b) => a.booking_date.localeCompare(b.booking_date));

  return { countries: summaries, reschedule, outstanding, totalJobs: rows.length };
});
