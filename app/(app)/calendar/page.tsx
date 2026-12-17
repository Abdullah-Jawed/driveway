import { Suspense } from "react";

import { BookingCalendar } from "@/components/calendar/booking-calendar";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { todayInTimezone } from "@/lib/format";
import { getLocationTree, getServiceAreas } from "@/lib/queries/locations";

export const metadata = { title: "Calendar" };

async function CalendarView() {
  const [tree, serviceAreas] = await Promise.all([getLocationTree(), getServiceAreas()]);

  // "Today" belongs to the place the work happens, not to whoever is looking
  // at the screen: the owner can be in a third country, and in Texas it is
  // still yesterday while New Zealand is a day ahead.
  const countries = [...new Set(serviceAreas.map((area) => area.country))];
  const todayByCountry: Record<string, string> = {};
  for (const name of countries) {
    const area = serviceAreas.find((entry) => entry.country === name);
    const timezone =
      tree.countries
        .find((country) => country.name === name)
        ?.states.find((state) => state.name === area?.state)
        ?.cities.find((city) => city.name === area?.city)?.timezone ?? "Pacific/Auckland";
    todayByCountry[name] = todayInTimezone(timezone);
  }

  return (
    <div className="reveal">
      <BookingCalendar
        todayByCountry={todayByCountry}
        defaultCountry={countries[0] ?? "New Zealand"}
        countries={countries}
      />
    </div>
  );
}

function CalendarSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Skeleton className="h-11 w-40 rounded-xl" />
        <Skeleton className="h-6 w-48 rounded-lg" />
        <Skeleton className="ml-auto h-11 w-64 rounded-full" />
      </div>
      <Skeleton className="h-[32rem] w-full rounded-2xl" />
    </div>
  );
}

export default function CalendarPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar"
        description="Drag a job to move it, or tap a slot to book one."
      />
      <Suspense fallback={<CalendarSkeleton />}>
        <CalendarView />
      </Suspense>
    </div>
  );
}
