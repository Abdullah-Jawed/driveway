import { formatDistanceToNow } from "date-fns";
import { History } from "lucide-react";

import { formatMoney } from "@/lib/format";
import type { ActivityEntry } from "@/lib/queries/bookings";
import {
  CANCELLATION_REASON_LABEL,
  JOB_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/validation/booking";
import type { CancellationReason, CurrencyCode, JobStatus, PaymentStatus } from "@/types/database";

const ACTION_LABEL: Record<string, string> = {
  created: "Booking created",
  updated: "Details updated",
  status_changed: "Job status changed",
  payment_changed: "Payment changed",
  deleted: "Booking deleted",
  restored: "Booking restored",
};

const FIELD_LABEL: Record<string, string> = {
  booking_date: "Date",
  booking_time: "Time",
  customer_name: "Customer",
  phone: "Phone",
  address: "Address",
  city: "City",
  state: "State",
  postcode: "Postcode",
  country: "Country",
  vehicle: "Vehicle",
  service_name: "Service",
  addons: "Add-ons",
  service_price: "Service price",
  travel_charge: "Travel charge",
  total_amount: "Total",
  job_status: "Job status",
  cancellation_reason: "Cancelled by",
  payment_status: "Payment",
  notes: "Notes",
  assigned_technician_id: "Technician",
};

function readable(field: string, value: unknown, currency: CurrencyCode): string {
  if (value === null || value === undefined || value === "") return "empty";

  if (field === "job_status") return JOB_STATUS_LABEL[value as JobStatus] ?? String(value);
  if (field === "payment_status") return PAYMENT_STATUS_LABEL[value as PaymentStatus] ?? String(value);
  if (field === "cancellation_reason") {
    return CANCELLATION_REASON_LABEL[value as CancellationReason] ?? String(value);
  }
  if (["service_price", "travel_charge", "total_amount", "addons_total"].includes(field)) {
    return formatMoney(Number(value), currency);
  }
  if (Array.isArray(value)) return value.length ? `${value.length} selected` : "none";
  if (typeof value === "object") return JSON.stringify(value);

  return String(value);
}

export function ActivityLog({
  entries,
  currency,
}: {
  entries: ActivityEntry[];
  currency: CurrencyCode;
}) {
  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>;
  }

  return (
    <ol className="space-y-4">
      {entries.map((entry) => {
        const changes = Object.entries(entry.changes ?? {}).filter(
          ([field]) => FIELD_LABEL[field] !== undefined,
        );

        return (
          <li key={entry.id} className="flex gap-3">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-50">
              <History className="size-4 text-brand-600" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">
                {ACTION_LABEL[entry.action] ?? entry.action}
              </p>
              <p className="text-xs text-muted-foreground">
                {entry.actor_name ?? "Someone"} ·{" "}
                {formatDistanceToNow(new Date(entry.created_at), { addSuffix: true })}
              </p>
              {changes.length > 0 ? (
                <ul className="mt-1.5 space-y-0.5 text-sm text-muted-foreground">
                  {changes.map(([field, change]) => (
                    <li key={field}>
                      <span className="text-slate-700">{FIELD_LABEL[field]}:</span>{" "}
                      {readable(field, change.from, currency)} →{" "}
                      <span className="text-slate-700">
                        {readable(field, change.to, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
