import { Suspense } from "react";
import Link from "next/link";
import { CalendarClock, CalendarPlus, CircleDollarSign } from "lucide-react";

import { DayPlanCard } from "@/components/dashboard/day-plan-card";
import { JobListCard } from "@/components/dashboard/job-list";
import { RevenueChart } from "@/components/dashboard/revenue-chart";
import { SlotChecker } from "@/components/dashboard/slot-checker";
import { CountryJobStats, CountryMoney } from "@/components/dashboard/stat-cards";
import { StatusMix } from "@/components/dashboard/status-mix";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { ChartSkeleton, StatGridSkeleton, ListRowsSkeleton } from "@/components/skeletons";
import { formatMoney } from "@/lib/format";
import { getDashboardData } from "@/lib/queries/dashboard";

export const metadata = { title: "Dashboard" };

async function DashboardContent() {
  const data = await getDashboardData();

  if (data.totalJobs === 0) {
    return (
      <EmptyState
        icon={CalendarPlus}
        title="No bookings yet"
        description="Add the first booking and the numbers, today's run and the charts fill in from there."
        action={
          <Button asChild>
            <Link href="/bookings/new">New booking</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="reveal space-y-8">
      {/* -------- Today, per country ------------------------------------- */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
          Today and tomorrow
        </h2>
        <div className="grid gap-3 lg:grid-cols-2">
          {data.countries.map((summary) => (
            <DayPlanCard key={summary.country} summary={summary} />
          ))}
        </div>
      </section>

      {/* -------- Jobs first, then the money, one block per country ------- */}
      {data.countries.map((summary) => (
        <section key={summary.country} className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              {summary.country} · {summary.currency}
            </h2>
            <p className="text-xs text-muted-foreground">
              {summary.weekJobs} {summary.weekJobs === 1 ? "job" : "jobs"} this week ·{" "}
              {formatMoney(summary.weekBooked, summary.currency)}
            </p>
          </div>

          <CountryJobStats summary={summary} />
          <CountryMoney summary={summary} />

          <div className="grid gap-3 lg:grid-cols-3">
            <div className="card-surface p-4 lg:col-span-2">
              <RevenueChart points={summary.months} currency={summary.currency} />
            </div>
            <div className="card-surface p-4">
              <StatusMix summary={summary} />
            </div>
          </div>
        </section>
      ))}

      {/* -------- The two piles that need chasing ------------------------- */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
          Needs attention
        </h2>
        <div className="grid gap-3 lg:grid-cols-2">
          <JobListCard
            icon={CalendarClock}
            title="Waiting for a new date"
            description={`${data.reschedule.length} ${data.reschedule.length === 1 ? "job" : "jobs"}`}
            jobs={data.reschedule}
            showDate
            emptyTitle="Nothing to reschedule"
            emptyDescription="Every job has a date that still stands."
            moreHref="/bookings?status=reschedule"
          />
          <JobListCard
            icon={CircleDollarSign}
            title="Outstanding payments"
            description="Done, not paid"
            jobs={data.outstanding}
            showDate
            showPayment
            emptyTitle="Everything is paid"
            emptyDescription="No finished job is waiting on money."
            moreHref="/bookings?status=done&payment=unpaid"
          />
        </div>
      </section>

      {/* -------- Check a slot -------------------------------------------- */}
      <SlotChecker
        countries={data.countries.map((summary) => ({
          country: summary.country,
          timeZone: summary.timeZone,
          today: summary.today,
        }))}
      />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-3 lg:grid-cols-2">
        <ListRowsSkeleton rows={3} />
        <ListRowsSkeleton rows={3} />
      </div>
      <StatGridSkeleton />
      <ChartSkeleton />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="How many jobs, how they are going, and the money behind them — each country on its own numbers."
        actions={
          <Button asChild>
            <Link href="/bookings/new">New booking</Link>
          </Button>
        }
      />
      {/* The numbers depend on the clock, so they stream in behind Suspense. */}
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}
