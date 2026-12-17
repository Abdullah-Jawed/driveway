import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import { JobStatusBadge, PaymentBadge } from "@/components/bookings/status-badge";
import { formatDateCompact, formatMoney, formatTime } from "@/lib/format";
import type { BookingLite } from "@/lib/queries/dashboard";

/**
 * The dashboard's recurring shape: a card, a list of jobs, one tap into the
 * booking. Used for today's run, the reschedule pile and unpaid jobs.
 */
export function JobListCard({
  title,
  description,
  jobs,
  icon: Icon,
  emptyTitle,
  emptyDescription,
  showDate = false,
  showPayment = false,
  limit = 6,
  moreHref,
}: {
  title: string;
  description?: string;
  jobs: BookingLite[];
  icon: LucideIcon;
  emptyTitle: string;
  emptyDescription?: string;
  showDate?: boolean;
  showPayment?: boolean;
  limit?: number;
  moreHref?: string;
}) {
  const shown = jobs.slice(0, limit);
  const hidden = jobs.length - shown.length;

  return (
    <section className="card-surface flex flex-col p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
      </header>

      {shown.length === 0 ? (
        <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-slate-50 px-3 py-3">
          <Icon className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-700">{emptyTitle}</p>
            {emptyDescription ? (
              <p className="mt-0.5 text-xs text-muted-foreground">{emptyDescription}</p>
            ) : null}
          </div>
        </div>
      ) : (
        <JobRows jobs={shown} showDate={showDate} showPayment={showPayment} />
      )}

      {hidden > 0 && moreHref ? (
        <Link
          href={moreHref}
          className="mt-3 text-xs font-medium text-brand-700 underline-offset-2 hover:underline"
        >
          {hidden} more →
        </Link>
      ) : null}
    </section>
  );
}

/** The list itself: time (or date), who and where, money, status. */
export function JobRows({
  jobs,
  showDate = false,
  showPayment = false,
}: {
  jobs: BookingLite[];
  showDate?: boolean;
  showPayment?: boolean;
}) {
  return (
    <ul className="mt-1 divide-y divide-border">
      {jobs.map((job) => (
        <li key={job.id}>
          <Link
            href={`/bookings/${job.id}`}
            className="-mx-2 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-2 py-2.5 transition-colors hover:bg-brand-50/60"
          >
            <span className="w-16 shrink-0 text-sm font-medium tabular-nums text-slate-900">
              {showDate ? formatDateCompact(job.booking_date) : formatTime(job.booking_time)}
            </span>

            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-slate-900">
                {job.customer_name}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {job.city} · {job.vehicle}
              </span>
            </span>

            <span className="text-sm font-medium tabular-nums text-slate-900">
              {formatMoney(job.total_amount, job.currency)}
            </span>

            {showPayment ? (
              <PaymentBadge status={job.payment_status} />
            ) : (
              <JobStatusBadge status={job.job_status} reason={job.cancellation_reason} />
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
