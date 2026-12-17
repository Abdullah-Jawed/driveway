import type { NextRequest } from "next/server";

import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { digitsOf } from "@/lib/format";
import type { BookingRow } from "@/types/database";

export type SearchHit = {
  id: string;
  booking_number: number;
  customer_name: string;
  phone: string;
  vehicle: string;
  city: string;
  country: string;
  booking_date: string;
  booking_time: string;
  job_status: BookingRow["job_status"];
  currency: BookingRow["currency"];
  total_amount: number;
};

const COLUMNS =
  "id,booking_number,customer_name,phone,vehicle,city,country,booking_date,booking_time,job_status,currency,total_amount";

/**
 * The ⌘K palette: GET /api/search?q=slader
 * Bookings only — a customer is their bookings, so a name match finds both.
 */
export async function GET(request: NextRequest) {
  await requireUser();

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 2) {
    return Response.json({ hits: [] }, { headers: { "cache-control": "no-store" } });
  }

  const supabase = await createClient();

  // A phone typed with spaces or a +64 prefix still has to match the digits
  // stored on the row, so a numeric search looks for the tail of the number.
  const digits = digitsOf(q);
  const escaped = q.replace(/[%,()]/g, " ");
  const terms = [
    `customer_name.ilike.%${escaped}%`,
    `vehicle.ilike.%${escaped}%`,
    `address.ilike.%${escaped}%`,
    `city.ilike.%${escaped}%`,
    `service_name.ilike.%${escaped}%`,
  ];
  if (digits.length >= 3) terms.push(`phone.ilike.%${digits.slice(-8)}%`);

  const { data, error } = await supabase
    .from("bookings")
    .select(COLUMNS)
    .is("deleted_at", null)
    .or(terms.join(","))
    .order("booking_date", { ascending: false })
    .limit(12);

  if (error) {
    return Response.json(
      { hits: [], error: error.message },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }

  const hits = (data ?? []) as unknown as SearchHit[];
  return Response.json({ hits }, { headers: { "cache-control": "no-store" } });
}
