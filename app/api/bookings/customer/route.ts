import type { NextRequest } from "next/server";

import { requireUser } from "@/lib/auth";
import { findCustomerByPhone } from "@/lib/queries/bookings";

/** Repeat-customer lookup for the booking form: GET /api/bookings/customer?phone=... */
export async function GET(request: NextRequest) {
  await requireUser();

  const phone = request.nextUrl.searchParams.get("phone") ?? "";
  const match = await findCustomerByPhone(phone);

  return Response.json({ match }, { headers: { "cache-control": "no-store" } });
}
