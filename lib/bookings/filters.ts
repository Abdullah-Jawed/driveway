import {
  CANCELLATION_REASONS,
  JOB_STATUSES,
  PAYMENT_STATUSES,
} from "@/lib/validation/booking";
import type { CancellationReason, JobStatus, PaymentStatus } from "@/types/database";

export const PAGE_SIZE = 25;

export const SORT_OPTIONS = [
  { value: "date_desc", label: "Latest first" },
  { value: "date_asc", label: "Soonest first" },
  { value: "created_desc", label: "Recently added" },
  { value: "amount_desc", label: "Highest amount" },
] as const;

export type SortKey = (typeof SORT_OPTIONS)[number]["value"];

export type BookingFilters = {
  /** Inclusive date range, "yyyy-MM-dd". A single day sets both to the same date. */
  from: string | null;
  to: string | null;
  country: string | null;
  state: string | null;
  city: string | null;
  status: JobStatus[];
  payment: PaymentStatus | null;
  reason: CancellationReason | null;
  technician: string | null;
  q: string | null;
  sort: SortKey;
  page: number;
};

export const EMPTY_FILTERS: BookingFilters = {
  from: null,
  to: null,
  country: null,
  state: null,
  city: null,
  status: [],
  payment: null,
  reason: null,
  technician: null,
  q: null,
  sort: "date_desc",
  page: 1,
};

type RawParams = Record<string, string | string[] | undefined> | URLSearchParams;

function read(params: RawParams, key: string): string | null {
  if (params instanceof URLSearchParams) return params.get(key);
  const value = params[key];
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/i;

/** URL -> filters. Anything unrecognised is dropped rather than trusted. */
export function parseFilters(params: RawParams): BookingFilters {
  const date = (key: string) => {
    const value = read(params, key);
    return value && ISO_DATE.test(value) ? value : null;
  };

  const statusRaw = read(params, "status");
  const status = (statusRaw ? statusRaw.split(",") : []).filter((value): value is JobStatus =>
    (JOB_STATUSES as readonly string[]).includes(value),
  );

  const payment = read(params, "payment");
  const reason = read(params, "reason");
  const technician = read(params, "technician");
  const sort = read(params, "sort");
  const page = Number.parseInt(read(params, "page") ?? "1", 10);

  return {
    from: date("from"),
    to: date("to"),
    country: read(params, "country"),
    state: read(params, "state"),
    city: read(params, "city"),
    status,
    payment: (PAYMENT_STATUSES as readonly string[]).includes(payment ?? "")
      ? (payment as PaymentStatus)
      : null,
    reason: (CANCELLATION_REASONS as readonly string[]).includes(reason ?? "")
      ? (reason as CancellationReason)
      : null,
    technician: technician && UUID.test(technician) ? technician : null,
    q: read(params, "q")?.trim() || null,
    sort: (SORT_OPTIONS.find((option) => option.value === sort)?.value ?? "date_desc") as SortKey,
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

/** Filters -> query string. Defaults are left out so shared links stay short. */
export function filtersToQuery(filters: BookingFilters): string {
  const params = new URLSearchParams();

  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.country) params.set("country", filters.country);
  if (filters.state) params.set("state", filters.state);
  if (filters.city) params.set("city", filters.city);
  if (filters.status.length) params.set("status", filters.status.join(","));
  if (filters.payment) params.set("payment", filters.payment);
  if (filters.reason) params.set("reason", filters.reason);
  if (filters.technician) params.set("technician", filters.technician);
  if (filters.q) params.set("q", filters.q);
  if (filters.sort !== "date_desc") params.set("sort", filters.sort);
  if (filters.page > 1) params.set("page", String(filters.page));

  return params.toString();
}

/** Everything except paging and sorting — what the "Clear all" button clears. */
export function activeFilterCount(filters: BookingFilters): number {
  return [
    filters.from || filters.to,
    filters.country,
    filters.state,
    filters.city,
    filters.status.length > 0 || null,
    filters.payment,
    filters.reason,
    filters.technician,
    filters.q,
  ].filter(Boolean).length;
}

/** True when exactly one day is in view, which is what "Copy day plan" needs. */
export function singleDate(filters: BookingFilters): string | null {
  return filters.from && filters.from === filters.to ? filters.from : null;
}
