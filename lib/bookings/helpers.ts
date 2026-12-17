/**
 * Shapes the booking form asks the server for while you type. Kept out of
 * lib/queries (which is server-only) so the client components can import the
 * types without dragging the Supabase client into the bundle.
 */

/** A customer this phone number has booked under before. */
export type CustomerMatch = {
  customer_name: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  country: string;
  postcode: string | null;
  vehicle: string;
  service_name: string;
  service_price: number;
  /** How many bookings this number already has. */
  bookings: number;
  last_booking_id: string;
  last_booking_date: string;
};

/** One of the jobs already in the diary for a given day. */
export type DayBooking = {
  id: string;
  booking_number: number;
  booking_time: string;
  customer_name: string;
  city: string;
  vehicle: string;
  job_status: string;
};

/** Jobs this close together on the same day are flagged as a clash. */
export const CONFLICT_WINDOW_MINUTES = 120;

export function minutesOf(time: string): number {
  const [hours, minutes] = time.split(":");
  return Number(hours) * 60 + Number(minutes);
}

/** Jobs within the conflict window of `time`, nearest first. */
export function conflictsFor(time: string, bookings: DayBooking[]): DayBooking[] {
  if (!time) return [];
  const target = minutesOf(time);
  return bookings
    .filter((booking) => Math.abs(minutesOf(booking.booking_time) - target) < CONFLICT_WINDOW_MINUTES)
    .sort(
      (a, b) =>
        Math.abs(minutesOf(a.booking_time) - target) -
        Math.abs(minutesOf(b.booking_time) - target),
    );
}
