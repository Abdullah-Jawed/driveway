import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { formatMoney } from "@/lib/format";
import type { CountrySummary } from "@/lib/queries/dashboard";
import { cn } from "@/lib/utils";

type Tone = "plain" | "paid" | "unpaid" | "pending";

const TONE: Record<Tone, string> = {
  plain: "text-slate-900",
  paid: "text-status-paid-fg",
  unpaid: "text-status-unpaid-fg",
  pending: "text-status-pending-fg",
};

export function StatCard({
  label,
  value,
  hint,
  tone = "plain",
  href,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: Tone;
  href?: string;
}) {
  const body = (
    <>
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className={cn("mt-2 text-3xl font-semibold tabular-nums", TONE[tone])}>{value}</p>
      {hint ? (
        <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
          {hint}
          {href ? <ArrowRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" /> : null}
        </p>
      ) : null}
    </>
  );

  if (!href) return <div className="card-surface p-4">{body}</div>;

  return (
    <Link
      href={href}
      className="card-surface group p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/40"
    >
      {body}
    </Link>
  );
}

/**
 * The headline per country is how many jobs there are — this week's load,
 * what is finished, what is still to do and what is still owed. Counts, not
 * dollars: this is what gets read before a working day.
 */
export function CountryJobStats({ summary }: { summary: CountrySummary }) {
  const base = `/bookings?country=${encodeURIComponent(summary.country)}`;

  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <StatCard
        label="This week"
        value={String(summary.weekJobs)}
        hint={
          summary.weekJobs === 0
            ? "Nothing booked yet"
            : `${summary.weekDone} done · ${summary.weekLeft} to go`
        }
        href={`${base}&from=${summary.weekStart}&to=${summary.weekEnd}`}
      />
      <StatCard
        label="Still to do"
        value={String(summary.counts.pending)}
        tone={summary.counts.pending > 0 ? "pending" : "plain"}
        hint="Pending jobs"
        href={`${base}&status=pending`}
      />
      <StatCard
        label="Done"
        value={String(summary.counts.done)}
        tone="paid"
        hint={`of ${summary.jobs} all time`}
        href={`${base}&status=done`}
      />
      <StatCard
        label="Unpaid"
        value={String(summary.outstandingJobs)}
        tone={summary.outstandingJobs > 0 ? "unpaid" : "plain"}
        hint="Done, not paid"
        href={`${base}&status=done&payment=unpaid`}
      />
    </div>
  );
}

/**
 * The money for ONE currency, kept to a single quiet strip under the counts.
 * NZD and USD never share a number — each country renders its own.
 */
export function CountryMoney({ summary }: { summary: CountrySummary }) {
  const money = (amount: number) => formatMoney(amount, summary.currency);
  const base = `/bookings?country=${encodeURIComponent(summary.country)}`;

  return (
    <div className="card-surface grid grid-cols-2 gap-x-6 gap-y-3 p-4 sm:grid-cols-4">
      <MoneyFigure label="Booked" value={money(summary.booked)} href={base} />
      <MoneyFigure
        label="Collected"
        value={money(summary.collected)}
        tone="paid"
        href={`${base}&payment=paid`}
      />
      <MoneyFigure
        label="Outstanding"
        value={money(summary.outstanding)}
        tone={summary.outstanding > 0 ? "unpaid" : "plain"}
        href={`${base}&status=done&payment=unpaid`}
      />
      <MoneyFigure
        label="Upcoming"
        value={money(summary.upcoming)}
        tone={summary.upcoming > 0 ? "pending" : "plain"}
        href={`${base}&status=pending`}
      />
    </div>
  );
}

function MoneyFigure({
  label,
  value,
  tone = "plain",
  href,
}: {
  label: string;
  value: string;
  tone?: Tone;
  href: string;
}) {
  return (
    <Link href={href} className="group block rounded-lg">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
      <p
        className={cn(
          "mt-0.5 text-lg font-semibold tabular-nums underline-offset-4 group-hover:underline",
          TONE[tone],
        )}
      >
        {value}
      </p>
    </Link>
  );
}
