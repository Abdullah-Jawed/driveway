"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  bookingFormSchema,
  type BookingFormValues,
  CANCELLATION_REASONS,
  JOB_STATUSES,
  PAYMENT_STATUSES,
} from "@/lib/validation/booking";

export type BookingActionResult = {
  ok?: boolean;
  id?: string;
  bookingNumber?: number;
  error?: string;
  fieldErrors?: Record<string, string>;
};

function toFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const path = issue.path.join(".");
    if (path && !out[path]) out[path] = issue.message;
  }
  return out;
}

/** Shapes validated form values into a database row. */
function toRow(values: z.output<typeof bookingFormSchema>) {
  return {
    booking_date: values.booking_date,
    booking_time: values.booking_time.length === 5 ? `${values.booking_time}:00` : values.booking_time,
    customer_name: values.customer_name,
    phone: values.phone,
    address: values.address,
    city: values.city,
    state: values.state,
    postcode: values.postcode?.trim() ? values.postcode.trim() : null,
    country: values.country,
    // No currency: the database reads it off the country, so a booking can
    // never be filed under the wrong money however this row was built.
    vehicle: values.vehicle,
    service_name: values.service_name,
    addons: values.addons,
    service_price: values.service_price,
    travel_charge: values.travel_charge,
    job_status: values.job_status,
    cancellation_reason: values.job_status === "cancelled" ? values.cancellation_reason ?? null : null,
    payment_status: values.payment_status,
    notes: values.notes?.trim() ? values.notes.trim() : null,
    assigned_technician_id: values.assigned_technician_id ?? null,
  };
}

function revalidateBookings(id?: string) {
  revalidatePath("/bookings");
  revalidatePath("/calendar");
  revalidatePath("/");
  if (id) revalidatePath(`/bookings/${id}`);
}

export async function createBookingAction(
  values: BookingFormValues,
  source: "manual" | "whatsapp_paste" = "manual",
): Promise<BookingActionResult> {
  await requireUser();

  const parsed = bookingFormSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .insert({ ...toRow(parsed.data), source })
    .select("id, booking_number")
    .single();

  if (error) return { error: error.message };

  revalidateBookings(data.id);
  return { ok: true, id: data.id, bookingNumber: data.booking_number };
}

export async function updateBookingAction(
  id: string,
  values: BookingFormValues,
): Promise<BookingActionResult> {
  await requireUser();

  const parsed = bookingFormSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .update(toRow(parsed.data))
    .eq("id", id)
    .select("id, booking_number")
    .single();

  if (error) return { error: error.message };

  revalidateBookings(id);
  return { ok: true, id: data.id, bookingNumber: data.booking_number };
}

const statusSchema = z.object({
  id: z.string().uuid(),
  job_status: z.enum(JOB_STATUSES),
  cancellation_reason: z.enum(CANCELLATION_REASONS).nullable().optional(),
});

export async function setJobStatusAction(
  input: z.input<typeof statusSchema>,
): Promise<BookingActionResult> {
  await requireUser();

  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid status" };
  if (parsed.data.job_status === "cancelled" && !parsed.data.cancellation_reason) {
    return { error: "Pick who cancelled the job" };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("bookings")
    .update({
      job_status: parsed.data.job_status,
      cancellation_reason:
        parsed.data.job_status === "cancelled" ? parsed.data.cancellation_reason ?? null : null,
    })
    .eq("id", parsed.data.id);

  if (error) return { error: error.message };

  revalidateBookings(parsed.data.id);
  return { ok: true };
}

const paymentSchema = z.object({
  id: z.string().uuid(),
  payment_status: z.enum(PAYMENT_STATUSES),
});

export async function setPaymentStatusAction(
  input: z.input<typeof paymentSchema>,
): Promise<BookingActionResult> {
  await requireUser();

  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid payment status" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("bookings")
    .update({ payment_status: parsed.data.payment_status })
    .eq("id", parsed.data.id);

  if (error) return { error: error.message };

  revalidateBookings(parsed.data.id);
  return { ok: true };
}

/** Soft delete, so the Undo toast can bring it straight back. */
export async function deleteBookingAction(id: string): Promise<BookingActionResult> {
  await requireUser();

  const supabase = await createClient();
  const { error } = await supabase
    .from("bookings")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return { error: error.message };

  revalidateBookings(id);
  return { ok: true };
}

export async function restoreBookingAction(id: string): Promise<BookingActionResult> {
  await requireUser();

  const supabase = await createClient();
  const { error } = await supabase.from("bookings").update({ deleted_at: null }).eq("id", id);

  if (error) return { error: error.message };

  revalidateBookings(id);
  return { ok: true };
}

const scheduleSchema = z.object({
  id: z.string().uuid(),
  booking_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date"),
  booking_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid time"),
});

/**
 * Moves a job to another slot. The calendar calls this on drag-and-drop, and
 * hands back the old slot so the toast can offer an undo.
 */
export async function rescheduleBookingAction(
  input: z.input<typeof scheduleSchema>,
): Promise<BookingActionResult> {
  await requireUser();

  const parsed = scheduleSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid date or time" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("bookings")
    .update({
      booking_date: parsed.data.booking_date,
      booking_time:
        parsed.data.booking_time.length === 5
          ? `${parsed.data.booking_time}:00`
          : parsed.data.booking_time,
    })
    .eq("id", parsed.data.id)
    .is("deleted_at", null);

  if (error) return { error: error.message };

  revalidateBookings(parsed.data.id);
  return { ok: true };
}
