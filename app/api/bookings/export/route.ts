import type { NextRequest } from "next/server";

import { requireUser } from "@/lib/auth";
import { parseFilters } from "@/lib/bookings/filters";
import { listAllBookings } from "@/lib/queries/bookings";
import {
  CANCELLATION_REASON_LABEL,
  JOB_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/validation/booking";

const COLUMNS = [
  "Booking number",
  "Date",
  "Time",
  "Customer name",
  "Phone",
  "Vehicle",
  "Address",
  "City",
  "State",
  "Postcode",
  "Country",
  "Currency",
  "Service",
  "Add-ons",
  "Service price",
  "Add-ons total",
  "Travel charge",
  "Total",
  "Job status",
  "Cancelled by",
  "Payment status",
  "Notes",
] as const;

/** Quote everything: names carry commas, notes carry line breaks. */
function cell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest) {
  await requireUser();

  const filters = parseFilters(request.nextUrl.searchParams);
  const rows = await listAllBookings(filters);

  const lines = [
    COLUMNS.map(cell).join(","),
    ...rows.map((booking) =>
      [
        booking.booking_number,
        booking.booking_date,
        booking.booking_time,
        booking.customer_name,
        // Leading zeros matter on NZ numbers, so the phone stays text.
        booking.phone,
        booking.vehicle,
        booking.address,
        booking.city,
        booking.state,
        booking.postcode,
        booking.country,
        booking.currency,
        booking.service_name,
        booking.addons.map((addon) => `${addon.name} (${addon.price})`).join(" + "),
        booking.service_price,
        booking.addons_total,
        booking.travel_charge,
        booking.total_amount,
        JOB_STATUS_LABEL[booking.job_status],
        booking.cancellation_reason ? CANCELLATION_REASON_LABEL[booking.cancellation_reason] : "",
        PAYMENT_STATUS_LABEL[booking.payment_status],
        booking.notes,
      ]
        .map(cell)
        .join(","),
    ),
  ];

  // The BOM keeps Excel from mangling non-ASCII names.
  const csv = `﻿${lines.join("\r\n")}`;
  const stamp = new Date().toISOString().slice(0, 10);

  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="driveway-detail-bookings-${stamp}.csv"`,
      "cache-control": "no-store",
    },
  });
}
