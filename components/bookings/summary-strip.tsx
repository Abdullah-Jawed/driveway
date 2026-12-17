import { formatMoney } from "@/lib/format";
import type { CurrencySummary, JobCounts } from "@/lib/queries/bookings";
import { cn } from "@/lib/utils";

/**
 * The jobs come first and the money second — the day is run on "how many
 * bookings, how many done, how many still owing", not on a dollar figure.
 *
 * Counts can be added across countries; money cannot. So the top row is one
 * set of totals, and the money below splits into a line per currency.
 */
export function SummaryStrip({
  total,
  counts,
  summaries,
}: {
  total: number;
  counts: JobCounts;
  summaries: CurrencySummary[];
}) {
  return (
    <div className="card-surface p-4">
      <div className="grid grid-cols-3 gap-x-4 gap-y-4 sm:flex sm:flex-wrap sm:items-start sm:gap-x-7">
        <Count label={total === 1 ? "booking" : "bookings"} value={total} hero />
        <Count label="done" value={counts.done} tone="done" />
        <Count label="pending" value={counts.pending} tone="pending" />
        {counts.reschedule > 0 ? (
          <Count label="reschedule" value={counts.reschedule} tone="reschedule" />
        ) : null}
        <Count label="unpaid" value={counts.unpaid} tone="unpaid" hint="done, not paid" />
        {counts.cancelled > 0 ? <Count label="cancelled" value={counts.cancelled} /> : null}
      </div>

      {summaries.length === 0 ? null : (
        <div className="mt-4 space-y-1.5 border-t border-border pt-3">
          {summaries.map((summary) => (
            <p
              key={summary.currency}
              className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm text-muted-foreground"
            >
              <span className="w-10 shrink-0 text-xs font-semibold tracking-wide text-slate-700 uppercase">
                {summary.currency}
              </span>
              <span className="font-medium text-slate-900 tabular-nums">
                {formatMoney(summary.booked, summary.currency)}
              </span>
              <span>booked</span>
              <span aria-hidden>·</span>
              <span className="font-medium text-status-done-fg tabular-nums">
                {formatMoney(summary.collected, summary.currency)}
              </span>
              <span>collected</span>
              <span aria-hidden>·</span>
              <span
                className={cn(
                  "font-medium tabular-nums",
                  summary.outstanding > 0 ? "text-status-unpaid-fg" : "text-slate-900",
                )}
              >
                {formatMoney(summary.outstanding, summary.currency)}
              </span>
              <span>outstanding</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

type Tone = "done" | "pending" | "reschedule" | "unpaid";

const TONE: Record<Tone, string> = {
  done: "text-status-done-fg",
  pending: "text-status-pending-fg",
  reschedule: "text-status-reschedule-fg",
  unpaid: "text-status-unpaid-fg",
};

function Count({
  label,
  value,
  hint,
  tone,
  hero = false,
}: {
  label: string;
  value: number;
  hint?: string;
  tone?: Tone;
  hero?: boolean;
}) {
  // A zero owing is good news, not a warning — it keeps the plain ink.
  const color = tone && value > 0 ? TONE[tone] : "text-slate-900";

  return (
    <div>
      <p
        className={cn(
          "font-semibold tabular-nums",
          hero ? "text-3xl" : "text-2xl",
          hero ? "text-slate-900" : color,
        )}
      >
        {value}
      </p>
      <p className="text-xs tracking-wide text-muted-foreground uppercase">
        {label}
        {hint ? <span className="hidden normal-case sm:inline"> · {hint}</span> : null}
      </p>
    </div>
  );
}
