import type { NextRequest } from "next/server";

import { requireUser } from "@/lib/auth";
import type { DayBooking } from "@/lib/bookings/helpers";
import { getBookingsOnDate } from "@/lib/queries/bookings";

/**
 * What is already booked on a day: GET /api/bookings/day?date=2026-12-18
 * `exclude` leaves out the booking being edited, so it never clashes with itself.
 */
export async function GET(request: NextRequest) {
  await requireUser();

  const params = request.nextUrl.searchParams;
  const date = params.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return Response.json({ bookings: [] }, { headers: { "cache-control": "no-store" } });
  }
  const exclude = params.get("exclude");
  // One detailer cannot be in two places at once — but Invercargill and
  // Midland are two places, so a country narrows the day to one of them.
  const country = params.get("country") ?? undefined;

  const rows = await getBookingsOnDate(date, country);
  const bookings: DayBooking[] = rows
    .filter((row) => row.id !== exclude && row.job_status !== "cancelled")
    .map((row) => ({
      id: row.id,
      booking_number: row.booking_number,
      booking_time: row.booking_time,
      customer_name: row.customer_name,
      city: row.city,
      vehicle: row.vehicle,
      job_status: row.job_status,
    }));

  return Response.json({ bookings }, { headers: { "cache-control": "no-store" } });
}
