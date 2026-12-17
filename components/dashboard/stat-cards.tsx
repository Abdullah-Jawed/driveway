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
      <p className={cn("mt-2 text-2xl font-semibold tabular-nums", TONE[tone])}>{value}</p>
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
 * One row of money per country. NZD and USD never share a number — each
 * country renders its own set, and nothing is ever summed across them.
 */
export function CountryStats({ summary }: { summary: CountrySummary }) {
  const money = (amount: number) => formatMoney(amount, summary.currency);
  const base = `/bookings?country=${encodeURIComponent(summary.country)}`;

  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <StatCard
        label="Booked"
        value={money(summary.booked)}
        hint={`${summary.jobs} ${summary.jobs === 1 ? "job" : "jobs"} all time`}
        href={base}
      />
      <StatCard
        label="Collected"
        value={money(summary.collected)}
        tone="paid"
        hint="Paid in full"
        href={`${base}&payment=paid`}
      />
      <StatCard
        label="Outstanding"
        value={money(summary.outstanding)}
        tone={summary.outstanding > 0 ? "unpaid" : "plain"}
        hint="Done but unpaid"
        href={`${base}&status=done&payment=unpaid`}
      />
      <StatCard
        label="Upcoming"
        value={money(summary.upcoming)}
        tone={summary.upcoming > 0 ? "pending" : "plain"}
        hint={`${summary.counts.pending} still to do`}
        href={`${base}&status=pending`}
      />
    </div>
  );
}
