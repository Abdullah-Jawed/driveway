import Link from "next/link";

import { JOB_STATUS_LABEL } from "@/lib/validation/booking";
import type { CountrySummary } from "@/lib/queries/dashboard";
import type { JobStatus } from "@/types/database";

const ORDER: JobStatus[] = ["pending", "reschedule", "done", "cancelled"];

const FILL: Record<JobStatus, string> = {
  pending: "bg-status-pending",
  reschedule: "bg-status-reschedule",
  done: "bg-status-done",
  cancelled: "bg-status-cancelled",
};

/**
 * Job mix as one segmented bar plus a labelled count per status.
 *
 * Deliberately not a pie: amber "Pending" and orange "Reschedule" sit too
 * close together for anyone to separate by colour alone (and green/orange is
 * the classic red-green problem), so every segment carries its written label
 * and number — the colour only echoes the badge used elsewhere in the app.
 */
export function StatusMix({ summary }: { summary: CountrySummary }) {
  const total = ORDER.reduce((sum, status) => sum + summary.counts[status], 0);
  const base = `/bookings?country=${encodeURIComponent(summary.country)}`;

  return (
    <div>
      <p className="text-sm font-medium text-slate-900">Job mix</p>

      {total === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">No jobs yet.</p>
      ) : (
        <>
          <div className="mt-3 flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-slate-100">
            {ORDER.filter((status) => summary.counts[status] > 0).map((status) => (
              <span
                key={status}
                className={`${FILL[status]} h-full`}
                style={{ width: `${(summary.counts[status] / total) * 100}%` }}
                aria-hidden
              />
            ))}
          </div>

          <ul className="mt-3 space-y-1">
            {ORDER.map((status) => (
              <li key={status}>
                <Link
                  href={`${base}&status=${status}`}
                  className="flex min-h-8 items-center gap-2 rounded-lg px-1 text-sm text-slate-700 transition-colors hover:bg-brand-50/60 hover:text-brand-700"
                >
                  <span className={`size-2.5 shrink-0 rounded-full ${FILL[status]}`} aria-hidden />
                  <span className="truncate">{JOB_STATUS_LABEL[status]}</span>
                  <span className="ml-auto font-medium tabular-nums text-slate-900">
                    {summary.counts[status]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          {summary.cancelledByTechnician > 0 ? (
            <Link
              href={`${base}&status=cancelled&reason=cancelled_by_technician`}
              className="mt-3 inline-block text-xs text-muted-foreground underline-offset-2 hover:text-brand-700 hover:underline"
            >
              {summary.cancelledByTechnician} cancelled by the technician
            </Link>
          ) : null}
        </>
      )}
    </div>
  );
}
