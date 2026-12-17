import type { NextRequest } from "next/server";

import { requireUser } from "@/lib/auth";
import { EMPTY_FILTERS } from "@/lib/bookings/filters";
import type { CalendarEvent } from "@/lib/bookings/calendar";
import { toCalendarEvent } from "@/lib/bookings/calendar";
import { listAllBookings } from "@/lib/queries/bookings";
import { JOB_STATUSES } from "@/lib/validation/booking";
import type { JobStatus } from "@/types/database";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The calendar's event source: GET /api/bookings/range?from=&to=&country=
 *
 * FullCalendar asks for whatever range it is about to draw, so the month,
 * week and day views all come through here.
 */
export async function GET(request: NextRequest) {
  await requireUser();

  const params = request.nextUrl.searchParams;
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  if (!ISO_DATE.test(from) || !ISO_DATE.test(to)) {
    return Response.json({ events: [] }, { headers: { "cache-control": "no-store" } });
  }

  const status = params
    .getAll("status")
    .filter((value): value is JobStatus => (JOB_STATUSES as readonly string[]).includes(value));

  const rows = await listAllBookings({
    ...EMPTY_FILTERS,
    from,
    to,
    country: params.get("country") ?? null,
    status,
  });

  const events: CalendarEvent[] = rows.map(toCalendarEvent);
  return Response.json({ events }, { headers: { "cache-control": "no-store" } });
}
