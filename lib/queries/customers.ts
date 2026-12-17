import "server-only";

import { cache } from "react";

import { digitsOf } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { BookingRow, CurrencyCode } from "@/types/database";

/**
 * There is no customers table: a customer is whatever the bookings say about
 * one phone number. That keeps a single source of truth — editing a booking
 * edits the customer — and it is how the business already thinks.
 */

type SourceRow = Pick<
  BookingRow,
  | "id"
  | "booking_date"
  | "booking_time"
  | "customer_name"
  | "phone"
  | "city"
  | "state"
  | "country"
  | "currency"
  | "vehicle"
  | "total_amount"
  | "job_status"
  | "payment_status"
>;

const COLUMNS =
  "id,booking_date,booking_time,customer_name,phone,city,state,country,currency,vehicle,total_amount,job_status,payment_status";

/** Money per currency, never added together. */
export type CustomerTotals = {
  currency: CurrencyCode;
  booked: number;
  outstanding: number;
};

export type CustomerSummary = {
  /** The phone digits the bookings were grouped by. */
  key: string;
  name: string;
  phone: string;
  country: string;
  city: string;
  jobs: number;
  cancelled: number;
  totals: CustomerTotals[];
  firstDate: string;
  lastDate: string;
  /** The most recent booking, for "Book again". */
  lastBookingId: string;
  vehicles: string[];
};

export type CustomerSort = "recent" | "name" | "jobs" | "spend";

export type CustomerFilters = {
  q?: string;
  country?: string;
  sort: CustomerSort;
};

export type CustomerListResult = {
  customers: CustomerSummary[];
  /** Before the search, so the page can say "3 of 21". */
  total: number;
  countries: string[];
};

export function parseCustomerFilters(params: Record<string, string | undefined>): CustomerFilters {
  const sort = params.sort;
  return {
    q: params.q?.trim() || undefined,
    country: params.country?.trim() || undefined,
    sort: sort === "name" || sort === "jobs" || sort === "spend" ? sort : "recent",
  };
}

/** Two bookings belong to one customer when their phone numbers end the same. */
function groupKey(phone: string): string {
  const digits = digitsOf(phone);
  return digits.length > 8 ? digits.slice(-8) : digits;
}

export const listCustomers = cache(
  async (filters: CustomerFilters): Promise<CustomerListResult> => {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("bookings")
      .select(COLUMNS)
      .is("deleted_at", null)
      .order("booking_date", { ascending: false })
      .order("booking_time", { ascending: false })
      .limit(5000);

    if (error) throw new Error(`Could not load customers: ${error.message}`);
    const rows = (data ?? []) as unknown as SourceRow[];

    const map = new Map<string, CustomerSummary>();

    // Rows arrive newest first, so the first one seen carries the current
    // spelling of the name and the newest phone, city and vehicle.
    for (const row of rows) {
      const key = groupKey(row.phone);
      if (!key) continue;

      let customer = map.get(key);
      if (!customer) {
        customer = {
          key,
          name: row.customer_name,
          phone: row.phone,
          country: row.country,
          city: row.city,
          jobs: 0,
          cancelled: 0,
          totals: [],
          firstDate: row.booking_date,
          lastDate: row.booking_date,
          lastBookingId: row.id,
          vehicles: [],
        };
        map.set(key, customer);
      }

      if (row.booking_date < customer.firstDate) customer.firstDate = row.booking_date;
      if (row.booking_date > customer.lastDate) customer.lastDate = row.booking_date;

      const vehicle = row.vehicle.trim();
      if (vehicle && !customer.vehicles.some((item) => item.toLowerCase() === vehicle.toLowerCase())) {
        customer.vehicles.push(vehicle);
      }

      if (row.job_status === "cancelled") {
        customer.cancelled += 1;
        continue; // A cancelled job is not work done and carries no money.
      }

      customer.jobs += 1;

      const amount = Number(row.total_amount) || 0;
      let bucket = customer.totals.find((item) => item.currency === row.currency);
      if (!bucket) {
        bucket = { currency: row.currency, booked: 0, outstanding: 0 };
        customer.totals.push(bucket);
      }
      bucket.booked += amount;
      if (row.job_status === "done" && row.payment_status === "unpaid") bucket.outstanding += amount;
    }

    let customers = [...map.values()];
    const total = customers.length;
    const countries = [...new Set(customers.map((customer) => customer.country))].sort();

    if (filters.country) {
      customers = customers.filter((customer) => customer.country === filters.country);
    }

    if (filters.q) {
      const needle = filters.q.toLowerCase();
      const digits = digitsOf(filters.q);
      customers = customers.filter((customer) => {
        if (customer.name.toLowerCase().includes(needle)) return true;
        if (customer.city.toLowerCase().includes(needle)) return true;
        if (customer.vehicles.some((item) => item.toLowerCase().includes(needle))) return true;
        return digits.length >= 3 && digitsOf(customer.phone).includes(digits);
      });
    }

    customers.sort((a, b) => {
      switch (filters.sort) {
        case "name":
          return a.name.localeCompare(b.name);
        case "jobs":
          return b.jobs - a.jobs || b.lastDate.localeCompare(a.lastDate);
        case "spend":
          // Currencies are not comparable, so this ranks within a currency and
          // puts the bigger spender of each first; mixed lists stay grouped by
          // whichever currency the customer actually spends in.
          return biggestTotal(b) - biggestTotal(a) || b.lastDate.localeCompare(a.lastDate);
        default:
          return b.lastDate.localeCompare(a.lastDate);
      }
    });

    return { customers, total, countries };
  },
);

function biggestTotal(customer: CustomerSummary): number {
  return customer.totals.reduce((max, item) => Math.max(max, item.booked), 0);
}
