"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis } from "recharts";

import { formatMoney } from "@/lib/format";
import type { MonthPoint } from "@/lib/queries/dashboard";
import type { CurrencyCode } from "@/types/database";

/**
 * Six months of money for ONE currency. Two currencies never share a chart,
 * an axis or a bar — a bar that mixed NZD and USD would be a lie.
 *
 * The two fills are steps of the same brand hue because they are parts of one
 * whole (collected ⊆ booked), not two identities: the top of each bar is what
 * was booked, the dark part is what has actually been collected.
 */
type Point = MonthPoint & { remaining: number };

export function RevenueChart({
  points,
  currency,
}: {
  points: MonthPoint[];
  currency: CurrencyCode;
}) {
  const data: Point[] = points.map((point) => ({
    ...point,
    remaining: Math.max(0, point.booked - point.collected),
  }));

  const collectedTotal = data.reduce((sum, point) => sum + point.collected, 0);
  const bookedTotal = data.reduce((sum, point) => sum + point.booked, 0);

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div>
          <p className="text-sm font-medium text-slate-900">Last six months</p>
          <p className="text-xs text-muted-foreground">
            {formatMoney(bookedTotal, currency)} booked · {formatMoney(collectedTotal, currency)}{" "}
            collected
          </p>
        </div>
        <Legend />
      </div>

      <div className="mt-3 h-[200px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 4 }} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
              dy={4}
            />
            <Tooltip
              cursor={{ fill: "var(--brand-50)" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const point = payload[0].payload as Point;
                return (
                  <div className="card-surface px-3 py-2 text-xs shadow-md">
                    <p className="font-medium text-slate-900">{point.label}</p>
                    <p className="mt-1 text-muted-foreground">
                      {point.jobs} {point.jobs === 1 ? "job" : "jobs"}
                    </p>
                    <p className="text-slate-900">
                      {formatMoney(point.booked, currency)} booked
                    </p>
                    <p className="text-slate-900">
                      {formatMoney(point.collected, currency)} collected
                    </p>
                  </div>
                );
              }}
            />
            {/* Collected sits on the baseline; the free end of the stack is the
                only rounded one, so the bar still reads from zero. */}
            <Bar dataKey="collected" stackId="money" fill="var(--brand-600)" stroke="var(--card)" strokeWidth={1.5}>
              {data.map((point) => (
                <Cell
                  key={`collected-${point.month}`}
                  radius={point.remaining > 0 ? 0 : ([4, 4, 0, 0] as unknown as number)}
                />
              ))}
            </Bar>
            <Bar
              dataKey="remaining"
              stackId="money"
              fill="var(--brand-200)"
              stroke="var(--card)"
              strokeWidth={1.5}
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function Legend() {
  return (
    <div className="flex items-center gap-3 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-brand-600" aria-hidden />
        Collected
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-brand-200" aria-hidden />
        Still to collect
      </span>
    </div>
  );
}
