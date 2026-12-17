import type { BookingRow } from "@/types/database";
import type {
  CancellationReason,
  CurrencyCode,
  JobStatus,
  PaymentStatus,
} from "@/types/database";

/**
 * A booking as the calendar draws it.
 *
 * `start` and `end` are deliberately naive ("2026-12-18T09:00:00", no zone).
 * A booking's time is local to the city it happens in — 9am in Invercargill
 * and 9am in Midland are both just "09:00" — so the calendar runs in UTC and
 * these strings go in and come out untouched. No conversion, ever.
 */
export type CalendarEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  extendedProps: {
    bookingNumber: number;
    time: string;
    city: string;
    state: string;
    country: string;
    vehicle: string;
    phone: string;
    serviceName: string;
    total: number;
    currency: CurrencyCode;
    jobStatus: JobStatus;
    paymentStatus: PaymentStatus;
    cancellationReason: CancellationReason | null;
  };
};

/** Jobs have no stored duration; two hours is the usual interior + exterior. */
export const JOB_BLOCK_MINUTES = 120;

export function toCalendarEvent(row: BookingRow): CalendarEvent {
  const time = row.booking_time.slice(0, 5);
  const [hours, minutes] = time.split(":").map(Number);
  const endMinutes = Math.min(hours * 60 + minutes + JOB_BLOCK_MINUTES, 23 * 60 + 59);
  const end = `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(
    endMinutes % 60,
  ).padStart(2, "0")}`;

  return {
    id: row.id,
    title: row.customer_name,
    start: `${row.booking_date}T${time}:00`,
    end: `${row.booking_date}T${end}:00`,
    extendedProps: {
      bookingNumber: row.booking_number,
      time,
      city: row.city,
      state: row.state,
      country: row.country,
      vehicle: row.vehicle,
      phone: row.phone,
      serviceName: row.service_name,
      total: Number(row.total_amount),
      currency: row.currency,
      jobStatus: row.job_status,
      paymentStatus: row.payment_status,
      cancellationReason: row.cancellation_reason,
    },
  };
}

/**
 * The status palette, as hex rather than CSS variables: FullCalendar writes
 * these into inline styles, where `var(--status-done)` would not resolve
 * against the calendar's own shadowed styles. Kept in step with globals.css.
 */
export const STATUS_COLORS: Record<JobStatus, { bg: string; border: string; text: string }> = {
  pending: { bg: "#fef3c7", border: "#f59e0b", text: "#92400e" },
  reschedule: { bg: "#ffedd5", border: "#f97316", text: "#9a3412" },
  done: { bg: "#dcfce7", border: "#16a34a", text: "#166534" },
  cancelled: { bg: "#f1f5f9", border: "#94a3b8", text: "#64748b" },
};
