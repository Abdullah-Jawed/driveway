import { z } from "zod";

export const JOB_STATUSES = ["pending", "reschedule", "done", "cancelled"] as const;
export const PAYMENT_STATUSES = ["paid", "unpaid"] as const;
export const CANCELLATION_REASONS = ["cancelled_by_client", "cancelled_by_technician"] as const;

export const JOB_STATUS_LABEL: Record<(typeof JOB_STATUSES)[number], string> = {
  pending: "Pending",
  reschedule: "Reschedule",
  done: "Done",
  cancelled: "Cancelled",
};

export const PAYMENT_STATUS_LABEL: Record<(typeof PAYMENT_STATUSES)[number], string> = {
  paid: "Paid",
  unpaid: "Unpaid",
};

export const CANCELLATION_REASON_LABEL: Record<(typeof CANCELLATION_REASONS)[number], string> = {
  cancelled_by_client: "Cancelled by client",
  cancelled_by_technician: "Cancelled by technician",
};

/** NZ (0275248512) and US (+1 432-553-0292) both have to pass. */
const phoneSchema = z
  .string()
  .trim()
  .min(6, "Phone number looks too short")
  .max(30, "Phone number looks too long")
  .refine((value) => {
    const digits = value.replace(/\D/g, "");
    return digits.length >= 7 && digits.length <= 15 && /^[+\d][\d\s()+-]*$/.test(value);
  }, "Enter a valid phone number");

export const addonSchema = z.object({
  name: z.string().min(1).max(80),
  price: z.number().min(0).max(100000),
});

export const bookingFormSchema = z
  .object({
    customer_name: z.string().trim().min(2, "Customer name is required").max(120),
    phone: phoneSchema,
    vehicle: z.string().trim().min(2, "Vehicle is required").max(120),
    address: z.string().trim().min(3, "Address is required").max(200),
    country: z.string().min(1, "Pick a country"),
    state: z.string().min(1, "Pick a state / region"),
    city: z.string().min(1, "Pick a city"),
    postcode: z.string().trim().max(12).optional(),
    booking_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
    booking_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Pick a time"),
    service_name: z.string().min(1, "Pick a service"),
    addons: z.array(addonSchema).max(20),
    service_price: z.number().min(0, "Price cannot be negative").max(100000),
    travel_charge: z.number().min(0, "Travel charge cannot be negative").max(100000),
    job_status: z.enum(JOB_STATUSES),
    cancellation_reason: z.enum(CANCELLATION_REASONS).nullable().optional(),
    payment_status: z.enum(PAYMENT_STATUSES),
    notes: z.string().trim().max(2000).optional(),
    assigned_technician_id: z.string().uuid().nullable().optional(),
  })
  .superRefine((value, ctx) => {
    // Mirrors the database CHECK: a reason exactly when the job is cancelled.
    if (value.job_status === "cancelled" && !value.cancellation_reason) {
      ctx.addIssue({
        code: "custom",
        path: ["cancellation_reason"],
        message: "Pick who cancelled the job",
      });
    }
    if (value.job_status !== "cancelled" && value.cancellation_reason) {
      ctx.addIssue({
        code: "custom",
        path: ["cancellation_reason"],
        message: "Only a cancelled job can have a cancellation reason",
      });
    }
  });

export type BookingFormValues = z.input<typeof bookingFormSchema>;
export type BookingFormOutput = z.output<typeof bookingFormSchema>;

export function addonsTotal(addons: { price: number }[]) {
  return addons.reduce((sum, addon) => sum + (Number(addon.price) || 0), 0);
}

export function bookingTotal(values: {
  service_price: number;
  travel_charge: number;
  addons: { price: number }[];
}) {
  return (
    (Number(values.service_price) || 0) +
    (Number(values.travel_charge) || 0) +
    addonsTotal(values.addons)
  );
}
