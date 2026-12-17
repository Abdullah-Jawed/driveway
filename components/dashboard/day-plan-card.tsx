import { CalendarCheck } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { JobRows } from "@/components/dashboard/job-list";
import { formatDateShort } from "@/lib/format";
import { formatDayPlan } from "@/lib/whatsapp";
import type { BookingLite, CountrySummary } from "@/lib/queries/dashboard";

/**
 * Today and tomorrow for one country, side by side in the same card.
 *
 * Tomorrow is not a nicety: the owner works from Pakistan, where it is still
 * the evening of the 17th while New Zealand is starting the 18th — so the
 * technician has to be reminded on the day before, from this card.
 */
export function DayPlanCard({ summary }: { summary: CountrySummary }) {
  return (
    <section className="card-surface flex flex-col p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-sm font-semibold text-slate-900">{summary.country}</h3>
        <p className="text-xs text-muted-foreground">
          {summary.weekJobs} {summary.weekJobs === 1 ? "job" : "jobs"} this week
        </p>
      </header>

      <DaySection label="Today" date={summary.today} jobs={summary.todayJobs} />
      <DaySection label="Tomorrow" date={summary.tomorrow} jobs={summary.tomorrowJobs} />
    </section>
  );
}

function DaySection({
  label,
  date,
  jobs,
}: {
  label: "Today" | "Tomorrow";
  date: string;
  jobs: BookingLite[];
}) {
  // A cancelled job is still worth seeing in the list, but it has no place in
  // the message the technician is sent.
  const plan = jobs.filter((job) => job.job_status !== "cancelled");

  return (
    <div className="mt-4 first:mt-3">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {label} <span className="font-normal normal-case">· {formatDateShort(date)}</span>
        </p>
        {plan.length > 0 ? (
          <CopyButton
            text={formatDayPlan(plan)}
            label="Copy plan"
            copiedLabel="Copied"
            toastMessage={`${label}'s plan copied — paste it to the technician`}
            variant="ghost"
            className="-my-1 h-8 px-2 text-xs text-brand-700 hover:bg-brand-50"
          />
        ) : null}
      </div>

      {jobs.length > 0 ? (
        <JobRows jobs={jobs} />
      ) : (
        <p className="mt-1 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-muted-foreground">
          <CalendarCheck className="size-4 shrink-0 text-slate-400" aria-hidden />
          Nothing booked {label.toLowerCase()}
        </p>
      )}
    </div>
  );
}
