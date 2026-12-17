import { formatDateDayLong, formatTimeCompact } from "@/lib/format";
import type { BookingAddon, BookingRow } from "@/types/database";

/**
 * Every WhatsApp message the dashboard produces is built here, so the wording
 * can be changed in one place.
 *
 * The target format, kept exactly as it is sent today:
 *
 *   Name : Slader Niue
 *   Address : 79 Avon Road, Clifton, Invercargill 9812
 *   Phone number : 0275248512
 *   Job : Subaru S4 (interior+exterior)
 *   Price : $260
 *   Date/Day : 18 November Wednesday
 *   Time : 9:00AM
 */

type MessageBooking = Pick<
  BookingRow,
  | "customer_name"
  | "phone"
  | "vehicle"
  | "address"
  | "city"
  | "postcode"
  | "service_name"
  | "addons"
  | "total_amount"
  | "booking_date"
  | "booking_time"
>;

/** Street line + city + postcode, without repeating a city the address already names. */
export function formatAddressLine(booking: Pick<MessageBooking, "address" | "city" | "postcode">) {
  const street = booking.address.trim().replace(/[,\s]+$/, "");
  const parts = [street];

  const alreadyNamesCity = street.toLowerCase().includes(booking.city.trim().toLowerCase());
  const tail = [alreadyNamesCity ? null : booking.city.trim(), booking.postcode?.trim() || null]
    .filter(Boolean)
    .join(" ");

  if (tail) parts.push(tail);
  return parts.join(", ");
}

/** "Subaru S4 (interior+exterior+seats shampoo)" */
export function formatJobLine(
  booking: Pick<MessageBooking, "vehicle" | "service_name" | "addons">,
) {
  const addons = (booking.addons ?? []) as BookingAddon[];
  const pieces = [
    // "Interior + Exterior" becomes "interior+exterior"
    booking.service_name.toLowerCase().replace(/\s*\+\s*/g, "+").trim(),
    ...addons.map((addon) => addon.name.toLowerCase().trim()),
  ].filter(Boolean);

  return `${booking.vehicle.trim()} (${pieces.join("+")})`;
}

/** "$260" — whole amounts carry no decimals. The currency code is not part of the message. */
export function formatPriceLine(total: number) {
  return `$${Number.isInteger(total) ? total : total.toFixed(2)}`;
}

export function formatBookingMessage(booking: MessageBooking): string {
  return [
    `Name : ${booking.customer_name.trim()}`,
    `Address : ${formatAddressLine(booking)}`,
    `Phone number : ${booking.phone.trim()}`,
    `Job : ${formatJobLine(booking)}`,
    `Price : ${formatPriceLine(booking.total_amount)}`,
    `Date/Day : ${formatDateDayLong(booking.booking_date)}`,
    `Time : ${formatTimeCompact(booking.booking_time)}`,
  ].join("\n");
}

/**
 * One day's jobs in a single message, in time order, separated by a blank
 * line — what the technician gets each morning.
 */
export function formatDayPlan(bookings: MessageBooking[]): string {
  return [...bookings]
    .sort((a, b) => a.booking_time.localeCompare(b.booking_time))
    .map((booking) => formatBookingMessage(booking))
    .join("\n\n");
}

/** Short, friendly note for the customer themselves. Tweak the wording here. */
export function formatCustomerConfirmation(booking: MessageBooking): string {
  return [
    `Hi ${booking.customer_name.trim().split(" ")[0]}, your car detail is booked.`,
    ``,
    `Date : ${formatDateDayLong(booking.booking_date)}`,
    `Time : ${formatTimeCompact(booking.booking_time)}`,
    `Address : ${formatAddressLine(booking)}`,
    `Service : ${formatJobLine(booking)}`,
    `Price : ${formatPriceLine(booking.total_amount)}`,
    ``,
    `See you then — Driveway Detail`,
  ].join("\n");
}
