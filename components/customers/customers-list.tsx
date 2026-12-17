import Link from "next/link";
import { CopyPlus, Users } from "lucide-react";

import { EmptyState } from "@/components/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate, formatDateCompact, formatMoney, formatPhone } from "@/lib/format";
import type { CustomerSummary } from "@/lib/queries/customers";

/** Everything a customer row links to starts from their phone number. */
function historyHref(customer: CustomerSummary) {
  return `/bookings?q=${encodeURIComponent(customer.phone)}`;
}

function Totals({ customer }: { customer: CustomerSummary }) {
  if (customer.totals.length === 0) return <span className="text-muted-foreground">—</span>;

  return (
    <span className="flex flex-col items-end gap-0.5">
      {customer.totals.map((total) => (
        <span key={total.currency} className="tabular-nums">
          {formatMoney(total.booked, total.currency)}
          {customer.totals.length > 1 ? (
            <span className="ml-1 text-xs text-muted-foreground">{total.currency}</span>
          ) : null}
        </span>
      ))}
    </span>
  );
}

function Outstanding({ customer }: { customer: CustomerSummary }) {
  const owed = customer.totals.filter((total) => total.outstanding > 0);
  if (owed.length === 0) return null;

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-status-unpaid-bg px-2 py-0.5 text-xs font-medium text-status-unpaid-fg">
      {owed.map((total) => formatMoney(total.outstanding, total.currency)).join(" · ")} owing
    </span>
  );
}

export function CustomersList({ customers }: { customers: CustomerSummary[] }) {
  if (customers.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No customers match"
        description="Try a different name, phone number or city."
      />
    );
  }

  return (
    <>
      {/* Phone: one card per customer. */}
      <ul className="space-y-3 lg:hidden">
        {customers.map((customer) => (
          <li key={customer.key} className="card-surface p-4">
            <Link href={historyHref(customer)} className="block">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-900">{customer.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatPhone(customer.phone, customer.country)}
                  </p>
                </div>
                <div className="shrink-0 text-right text-sm font-medium text-slate-900">
                  <Totals customer={customer} />
                </div>
              </div>

              <p className="mt-2 truncate text-sm text-muted-foreground">
                {customer.city} · {customer.vehicles[0] ?? "—"}
              </p>

              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>
                  {customer.jobs} {customer.jobs === 1 ? "job" : "jobs"}
                </span>
                <span>·</span>
                <span>last {formatDate(customer.lastDate)}</span>
                <Outstanding customer={customer} />
              </div>
            </Link>

            <Link
              href={`/bookings/new?from=${customer.lastBookingId}`}
              className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-brand-700"
            >
              <CopyPlus className="size-4" />
              Book again
            </Link>
          </li>
        ))}
      </ul>

      {/* Desktop: the same facts as a table. */}
      <div className="card-surface hidden overflow-hidden lg:block">
        <Table>
          <TableHeader>
            {/* Six columns, not eight: the phone sits under the name and the
                money carries its own "owing" badge, so nothing is pushed off
                the edge of a laptop screen. */}
            <TableRow>
              <TableHead className="w-56">Customer</TableHead>
              <TableHead>Where &amp; what</TableHead>
              <TableHead className="w-14 text-right">Jobs</TableHead>
              <TableHead className="w-32 text-right">Lifetime</TableHead>
              <TableHead className="w-24">Last job</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {customers.map((customer) => (
              <TableRow key={customer.key}>
                <TableCell className="max-w-56">
                  <Link
                    href={historyHref(customer)}
                    className="block truncate font-medium text-slate-900 underline-offset-2 hover:underline"
                  >
                    {customer.name}
                  </Link>
                  <span className="block text-xs text-muted-foreground">
                    {formatPhone(customer.phone, customer.country)}
                    {customer.cancelled > 0 ? ` · ${customer.cancelled} cancelled` : ""}
                  </span>
                </TableCell>
                <TableCell>
                  <span className="block truncate text-slate-900">{customer.city}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {customer.vehicles.slice(0, 2).join(", ") || "—"}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{customer.jobs}</TableCell>
                <TableCell className="text-right font-medium text-slate-900">
                  <Totals customer={customer} />
                  <span className="mt-0.5 block">
                    <Outstanding customer={customer} />
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {formatDateCompact(customer.lastDate)}
                  <span className="block text-xs">{customer.lastDate.slice(0, 4)}</span>
                </TableCell>
                <TableCell>
                  <Link
                    href={`/bookings/new?from=${customer.lastBookingId}`}
                    title={`Book ${customer.name} again`}
                    className="inline-flex size-9 items-center justify-center rounded-lg text-brand-700 transition-colors hover:bg-brand-50"
                  >
                    <CopyPlus className="size-4" />
                    <span className="sr-only">Book again</span>
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
