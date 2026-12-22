import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { BookingQuickActions } from "@/components/bookings/booking-actions";
import { JobStatusBadge, PaymentBadge } from "@/components/bookings/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateShort, formatMoney, formatPhone, formatTime } from "@/lib/format";
import type { BookingRow } from "@/types/database";

/** Desktop table and mobile cards show the same booking, side by side in one file. */
export function BookingsList({ rows }: { rows: BookingRow[] }) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border border-border bg-white lg:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-14">#</TableHead>
              <TableHead className="w-36">Date &amp; time</TableHead>
              <TableHead className="w-1/5">Customer</TableHead>
              <TableHead className="w-1/5">Vehicle &amp; service</TableHead>
              <TableHead className="w-1/5">Location</TableHead>
              <TableHead className="w-28 text-right">Total</TableHead>
              <TableHead className="w-52">Status</TableHead>
              <TableHead className="w-14" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((booking) => (
              <TableRow key={booking.id} className="align-top">
                <TableCell className="py-3 font-medium text-muted-foreground">
                  {booking.booking_number}
                </TableCell>
                <TableCell className="py-3">
                  <Link href={`/bookings/${booking.id}`} className="font-medium hover:underline">
                    {formatDateShort(booking.booking_date)}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {formatTime(booking.booking_time)}
                  </p>
                </TableCell>
                <TableCell className="max-w-56 py-3 whitespace-normal">
                  <Link href={`/bookings/${booking.id}`} className="font-medium hover:underline">
                    {booking.customer_name}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {formatPhone(booking.phone, booking.country)}
                  </p>
                </TableCell>
                <TableCell className="max-w-48 py-3 whitespace-normal">
                  <p>{booking.vehicle}</p>
                  <p className="text-sm text-muted-foreground">
                    {booking.service_name}
                    {booking.addons.length ? ` +${booking.addons.length}` : ""}
                  </p>
                </TableCell>
                <TableCell className="py-3">
                  <p>{booking.city}</p>
                  <p className="text-sm text-muted-foreground">{booking.state}</p>
                </TableCell>
                <TableCell className="w-28 py-3 text-right font-semibold whitespace-nowrap">
                  {formatMoney(booking.total_amount, booking.currency)}
                  <p className="text-xs font-normal text-muted-foreground">{booking.currency}</p>
                </TableCell>
                <TableCell className="py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <JobStatusBadge
                      status={booking.job_status}
                      reason={booking.cancellation_reason}
                    />
                    <PaymentBadge status={booking.payment_status} />
                  </div>
                </TableCell>
                <TableCell className="py-2 text-right">
                  <BookingQuickActions booking={booking} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="space-y-3 lg:hidden">
        {rows.map((booking) => (
          <li key={booking.id} className="card-surface p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-brand-700">
                  {formatDateShort(booking.booking_date)} · {formatTime(booking.booking_time)}
                </p>
                <Link
                  href={`/bookings/${booking.id}`}
                  className="mt-0.5 flex items-center gap-1 text-base font-semibold text-slate-900"
                >
                  <span className="truncate">{booking.customer_name}</span>
                  <ChevronRight className="size-4 shrink-0 text-slate-400" />
                </Link>
                <p className="mt-0.5 truncate text-sm text-muted-foreground">
                  {booking.vehicle} · {booking.city}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="font-semibold whitespace-nowrap">
                  {formatMoney(booking.total_amount, booking.currency)}
                </span>
                <span className="text-xs text-muted-foreground">{booking.currency}</span>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <JobStatusBadge status={booking.job_status} reason={booking.cancellation_reason} />
                <PaymentBadge status={booking.payment_status} />
              </div>
              <BookingQuickActions booking={booking} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
