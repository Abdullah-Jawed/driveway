import { Suspense } from "react";
import { notFound } from "next/navigation";

import { BookingForm } from "@/components/bookings/booking-form";
import { FormSkeleton } from "@/components/bookings/form-skeleton";
import { PageHeader } from "@/components/page-header";
import { getAddons, getServices, getTechnicians } from "@/lib/queries/catalog";
import { getBookingById } from "@/lib/queries/bookings";
import { getLocationTree, getServiceAreas } from "@/lib/queries/locations";
import { getCountries } from "@/lib/queries/countries";
import { toTimeInputValue } from "@/lib/format";
import type { BookingFormValues } from "@/lib/validation/booking";

export const metadata = { title: "Edit booking" };

async function EditBookingForm({ id }: { id: string }) {
  const booking = await getBookingById(id);
  if (!booking) notFound();

  const [tree, countries, serviceAreas, services, addons, technicians] = await Promise.all([
    getLocationTree(),
    getCountries(),
    getServiceAreas(),
    getServices(),
    getAddons(),
    getTechnicians(),
  ]);

  const defaultValues: BookingFormValues = {
    customer_name: booking.customer_name,
    phone: booking.phone,
    vehicle: booking.vehicle,
    address: booking.address,
    country: booking.country,
    state: booking.state,
    city: booking.city,
    postcode: booking.postcode ?? undefined,
    booking_date: booking.booking_date,
    booking_time: toTimeInputValue(booking.booking_time),
    service_name: booking.service_name,
    addons: booking.addons ?? [],
    service_price: Number(booking.service_price),
    travel_charge: Number(booking.travel_charge),
    job_status: booking.job_status,
    cancellation_reason: booking.cancellation_reason,
    payment_status: booking.payment_status,
    notes: booking.notes ?? undefined,
    assigned_technician_id: booking.assigned_technician_id,
  };

  return (
    <BookingForm
      tree={tree}
      countries={countries}
      serviceAreas={serviceAreas}
      services={services}
      addons={addons}
      technicians={technicians}
      defaultValues={defaultValues}
      bookingId={booking.id}
      bookingNumber={booking.booking_number}
    />
  );
}

export default async function EditBookingPage({ params }: PageProps<"/bookings/[id]/edit">) {
  const { id } = await params;

  return (
    <div className="space-y-6">
      <PageHeader title="Edit booking" description="Changes are recorded in the activity log." />
      <Suspense fallback={<FormSkeleton />}>
        <EditBookingForm id={id} />
      </Suspense>
    </div>
  );
}
