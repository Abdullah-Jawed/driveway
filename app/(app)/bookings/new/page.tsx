import { Suspense } from "react";

import { BookingForm } from "@/components/bookings/booking-form";
import { PageHeader } from "@/components/page-header";
import { FormSkeleton } from "@/components/bookings/form-skeleton";
import { getBookingById } from "@/lib/queries/bookings";
import { getAddons, getServices, getTechnicians } from "@/lib/queries/catalog";
import { getLocationTree, getServiceAreas } from "@/lib/queries/locations";
import { getCountries } from "@/lib/queries/countries";
import { currencyFor } from "@/lib/countries";
import { toTimeInputValue } from "@/lib/format";
import type { BookingFormValues } from "@/lib/validation/booking";

export const metadata = { title: "New booking" };

async function NewBookingForm({
  date,
  time,
  from,
}: {
  date?: string;
  time?: string;
  /** Booking to copy: /bookings/new?from=<id>, the "Duplicate" action. */
  from?: string;
}) {
  const [tree, countries, serviceAreas, services, addons, technicians, source] =
    await Promise.all([
      getLocationTree(),
      getCountries(),
      getServiceAreas(),
      getServices(),
      getAddons(),
      getTechnicians(),
      from ? getBookingById(from) : null,
    ]);

  const firstService = services[0];
  // The form opens with no country chosen, so the price it suggests is the one
  // for wherever we work most — the first pinned service area.
  const defaultCountry = serviceAreas[0]?.country ?? countries[0]?.name ?? "";
  const defaultPrice =
    Number(firstService?.prices?.[currencyFor(countries, defaultCountry)]) || 0;

  // A duplicate copies the customer, the car and the price — everything that
  // would be retyped — but never the old job's status, payment or notes.
  const defaultValues: BookingFormValues = source
    ? {
        customer_name: source.customer_name,
        phone: source.phone,
        vehicle: source.vehicle,
        address: source.address,
        country: source.country,
        state: source.state,
        city: source.city,
        postcode: source.postcode ?? undefined,
        booking_date: date ?? "",
        booking_time: time ?? toTimeInputValue(source.booking_time),
        service_name: source.service_name,
        addons: source.addons ?? [],
        service_price: Number(source.service_price),
        travel_charge: Number(source.travel_charge),
        job_status: "pending",
        cancellation_reason: null,
        payment_status: "unpaid",
        notes: undefined,
        assigned_technician_id: source.assigned_technician_id,
      }
    : {
        customer_name: "",
        phone: "",
        vehicle: "",
        address: "",
        country: "",
        state: "",
        city: "",
        postcode: undefined,
        booking_date: date ?? "",
        booking_time: time ?? "09:00",
        service_name: firstService?.name ?? "",
        addons: [],
        service_price: defaultPrice,
        travel_charge: 0,
        job_status: "pending",
        cancellation_reason: null,
        payment_status: "unpaid",
        notes: undefined,
        assigned_technician_id: null,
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
    />
  );
}

export default async function NewBookingPage({ searchParams }: PageProps<"/bookings/new">) {
  const params = await searchParams;
  const date = typeof params.date === "string" ? params.date : undefined;
  const time = typeof params.time === "string" ? params.time : undefined;
  const from = typeof params.from === "string" ? params.from : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title={from ? "Duplicate booking" : "New booking"}
        description={
          from
            ? "Same customer and price — set the new date and time."
            : "Pick the city and the price fills in itself."
        }
      />
      <Suspense fallback={<FormSkeleton />}>
        <NewBookingForm date={date} time={time} from={from} />
      </Suspense>
    </div>
  );
}
