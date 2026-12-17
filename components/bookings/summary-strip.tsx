import { formatMoney } from "@/lib/format";
import type { CurrencySummary } from "@/lib/queries/bookings";

/**
 * NZD and USD never share a number. Each currency gets its own block, which is
 * why this is a list and not a single "total".
 */
export function SummaryStrip({
  total,
  summaries,
}: {
  total: number;
  summaries: CurrencySummary[];
}) {
  return (
    <div className="card-surface flex flex-col gap-4 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-6">
      <div>
        <p className="text-2xl font-semibold text-slate-900">{total}</p>
        <p className="text-xs tracking-wide text-muted-foreground uppercase">
          {total === 1 ? "booking" : "bookings"}
        </p>
      </div>

      {summaries.length === 0 ? null : <div className="hidden h-10 w-px bg-border sm:block" />}

      {summaries.map((summary) => (
        <div key={summary.currency} className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Figure
            label={`${summary.currency} booked`}
            value={formatMoney(summary.booked, summary.currency)}
            hint={`${summary.count} ${summary.count === 1 ? "job" : "jobs"}`}
          />
          <Figure
            label="Collected"
            value={formatMoney(summary.collected, summary.currency)}
            tone="done"
          />
          <Figure
            label="Outstanding"
            value={formatMoney(summary.outstanding, summary.currency)}
            tone={summary.outstanding > 0 ? "unpaid" : undefined}
          />
        </div>
      ))}
    </div>
  );
}

function Figure({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "done" | "unpaid";
}) {
  const color =
    tone === "done"
      ? "text-status-done-fg"
      : tone === "unpaid"
        ? "text-status-unpaid-fg"
        : "text-slate-900";

  return (
    <div>
      <p className={`text-lg font-semibold ${color}`}>{value}</p>
      <p className="text-xs tracking-wide text-muted-foreground uppercase">
        {label}
        {hint ? <span className="normal-case"> · {hint}</span> : null}
      </p>
    </div>
  );
}
