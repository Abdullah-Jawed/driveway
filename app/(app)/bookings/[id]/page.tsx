import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, MessageCircle, Pencil, Phone, UserRound } from "lucide-react";

import { ActivityLog } from "@/components/bookings/activity-log";
import { BookingQuickActions } from "@/components/bookings/booking-actions";
import { JobStatusBadge, PaymentBadge } from "@/components/bookings/status-badge";
import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";
import { DetailSkeleton } from "@/components/skeletons";
import { buttonVariants } from "@/components/ui/button";
import {
  formatDate,
  formatMoney,
  formatPhone,
  formatTime,
  mapsHref,
  telHref,
  weekdayOf,
  whatsappHref,
} from "@/lib/format";
import { getBookingActivity, getBookingById } from "@/lib/queries/bookings";
import { getCountries } from "@/lib/queries/countries";
import { getTechnicians } from "@/lib/queries/catalog";
import { formatAddressLine, formatBookingMessage, formatCustomerConfirmation } from "@/lib/whatsapp";

export const metadata = { title: "Booking" };

export default async function BookingDetailPage({ params }: PageProps<"/bookings/[id]">) {
  const { id } = await params;

  return (
    <Suspense fallback={<DetailSkeleton />}>
      <BookingDetail id={id} />
    </Suspense>
  );
}

async function BookingDetail({ id }: { id: string }) {
  const booking = await getBookingById(id);
  if (!booking) notFound();

  // getCountries also settles how this booking's phone number dials.
  const [activity, technicians] = await Promise.all([
    getBookingActivity(id),
    getTechnicians(),
    getCountries(),
  ]);
  const technician = technicians.find((entry) => entry.id === booking.assigned_technician_id);

  return (
    <div className="reveal space-y-6">
      <PageHeader
        title={`#${booking.booking_number} · ${booking.customer_name}`}
        description={`${formatDate(booking.booking_date)} · ${weekdayOf(booking.booking_date)} · ${formatTime(booking.booking_time)}`}
        actions={
          <>
            <Link
              href={`/bookings/${booking.id}/edit`}
              className={buttonVariants({ variant: "outline", className: "h-11 gap-2 rounded-xl" })}
            >
              <Pencil className="size-4" />
              Edit
            </Link>
            <BookingQuickActions booking={booking} />
          </>
        }
      />

      <div className="flex flex-wrap gap-2">
        <JobStatusBadge status={booking.job_status} reason={booking.cancellation_reason} />
        <PaymentBadge status={booking.payment_status} />
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          {booking.currency}
        </span>
      </div>

      {/* The two buttons that replace typing the message by hand. */}
      <div className="flex flex-wrap gap-2">
        <CopyButton
          text={formatBookingMessage(booking)}
          label="Copy details"
          toastMessage="Booking copied — paste it into WhatsApp"
          className="h-11 rounded-xl"
        />
        <CopyButton
          text={formatCustomerConfirmation(booking)}
          label="Copy customer confirmation"
          toastMessage="Confirmation copied"
          variant="outline"
          className="h-11 rounded-xl"
        />
        <a
          href={telHref(booking.phone, booking.country)}
          className={buttonVariants({ variant: "outline", className: "h-11 gap-2 rounded-xl" })}
        >
          <Phone className="size-4" />
          Call
        </a>
        <a
          href={whatsappHref(booking.phone, booking.country)}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({ variant: "outline", className: "h-11 gap-2 rounded-xl" })}
        >
          <MessageCircle className="size-4" />
          WhatsApp
        </a>
        <a
          href={mapsHref(booking)}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({ variant: "outline", className: "h-11 gap-2 rounded-xl" })}
        >
          <MapPin className="size-4" />
          Maps
        </a>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="card-surface space-y-4 p-4 sm:p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">Job</h2>

          <dl className="grid gap-4 sm:grid-cols-2">
            <Entry label="Customer" value={booking.customer_name} />
            <Entry label="Phone" value={formatPhone(booking.phone, booking.country)} />
            <Entry label="Vehicle" value={booking.vehicle} />
            <Entry label="Service" value={booking.service_name} />
            <Entry label="Address" value={formatAddressLine(booking)} className="sm:col-span-2" />
            <Entry label="City" value={`${booking.city}, ${booking.state}`} />
            <Entry label="Country" value={booking.country} />
            <Entry
              label="Technician"
              value={technician?.name ?? "Unassigned"}
              className="sm:col-span-2"
            />
            {booking.notes ? (
              <Entry label="Notes" value={booking.notes} className="sm:col-span-2" />
            ) : null}
          </dl>
        </section>

        <section className="card-surface space-y-4 p-4 sm:p-5">
          <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">Price</h2>

          <dl className="space-y-2.5 text-sm">
            <Money label="Service" value={booking.service_price} currency={booking.currency} />
            {booking.addons.map((addon) => (
              <Money
                key={addon.name}
                label={addon.name}
                value={addon.price}
                currency={booking.currency}
              />
            ))}
            <Money label="Travel" value={booking.travel_charge} currency={booking.currency} />
            <div className="flex items-baseline justify-between border-t border-border pt-2.5">
              <dt className="font-medium text-slate-900">Total</dt>
              <dd className="text-lg font-semibold text-brand-700">
                {formatMoney(booking.total_amount, booking.currency)}
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  {booking.currency}
                </span>
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="card-surface space-y-4 p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <UserRound className="size-4 text-slate-400" />
          <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">History</h2>
        </div>
        <ActivityLog entries={activity} currency={booking.currency} />
      </section>
    </div>
  );
}

function Entry({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="text-xs tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-0.5 break-words text-slate-900">{value}</dd>
    </div>
  );
}

function Money({
  label,
  value,
  currency,
}: {
  label: string;
  value: number;
  currency: string;
}) {
  return (
    <div className="flex items-baseline justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-slate-900">{formatMoney(value, currency)}</dd>
    </div>
  );
}
