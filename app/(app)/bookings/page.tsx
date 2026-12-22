import { Suspense } from "react";
import Link from "next/link";
import { ClipboardList, Download, Plus } from "lucide-react";

import { BookingsFilterBar } from "@/components/bookings/filter-bar";
import { BookingsList } from "@/components/bookings/bookings-list";
import { BookingsPagination } from "@/components/bookings/pagination";
import { SummaryStrip } from "@/components/bookings/summary-strip";
import { CopyButton } from "@/components/copy-button";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { BookingsListSkeleton } from "@/components/skeletons";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  activeFilterCount,
  filtersToQuery,
  parseFilters,
  singleDate,
} from "@/lib/bookings/filters";
import { formatDate } from "@/lib/format";
import { getTechnicians } from "@/lib/queries/catalog";
import { listAllBookings, listBookings } from "@/lib/queries/bookings";
import { getLocationTree, getServiceAreas } from "@/lib/queries/locations";
import { getCountries } from "@/lib/queries/countries";
import { formatDayPlan } from "@/lib/whatsapp";

export const metadata = { title: "Bookings" };

export default function BookingsPage(props: PageProps<"/bookings">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Bookings"
        description="Filter, update and copy jobs straight to WhatsApp."
        actions={
          <Link
            href="/bookings/new"
            className={buttonVariants({ className: "h-11 gap-2 rounded-xl" })}
          >
            <Plus className="size-4" />
            New booking
          </Link>
        }
      />

      {/* searchParams is request data: it has to be read inside a boundary. */}
      <Suspense fallback={<BookingsListSkeleton />}>
        <BookingsView searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function BookingsView({
  searchParams,
}: {
  searchParams: PageProps<"/bookings">["searchParams"];
}) {
  const filters = parseFilters(await searchParams);

  const [result, tree, countries, serviceAreas, technicians] = await Promise.all([
    listBookings(filters),
    getLocationTree(),
    getCountries(),
    getServiceAreas(),
    getTechnicians(),
  ]);

  const day = singleDate(filters);
  const dayPlan = day ? formatDayPlan(await listAllBookings(filters)) : null;

  const query = filtersToQuery(filters);
  const exportHref = query
    ? `/api/bookings/export?${query}`
    : "/api/bookings/export";

  return (
    <div className="space-y-5">
      <BookingsFilterBar
        filters={filters}
        tree={tree}
        countries={countries}
        serviceAreas={serviceAreas}
        technicians={technicians.map((technician) => ({
          id: technician.id,
          name: technician.name,
        }))}
      />

      {/* `reveal` on the results only: the filter bar above must not blink
          every time one of its own chips is tapped. */}
      <div className="reveal space-y-5">
        <SummaryStrip total={result.total} counts={result.counts} summaries={result.summaries} />

        {result.rows.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title={
              activeFilterCount(filters) > 0
                ? "No bookings match these filters"
                : "No bookings yet"
            }
            description={
              activeFilterCount(filters) > 0
                ? "Try a wider date range, or clear the filters to see everything."
                : "Add the first job and it shows up here straight away."
            }
            action={
              activeFilterCount(filters) > 0 ? (
                <Link
                  href="/bookings"
                  className={buttonVariants({ variant: "outline" })}
                >
                  Clear filters
                </Link>
              ) : (
                <Link href="/bookings/new" className={buttonVariants()}>
                  <Plus className="size-4" />
                  New booking
                </Link>
              )
            }
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {/* One message with the whole day's jobs — only makes sense on one day. */}
                {dayPlan ? (
                  <CopyButton
                    text={dayPlan}
                    label={`Copy day plan · ${formatDate(day as string)}`}
                    copiedLabel="Day plan copied"
                    toastMessage="Day plan copied — paste it into WhatsApp"
                    className="h-10 rounded-xl"
                  />
                ) : null}
                <Button
                  asChild
                  variant="outline"
                  className="h-10 gap-2 rounded-xl"
                >
                  <a href={exportHref}>
                    <Download className="size-4" />
                    Export CSV
                  </a>
                </Button>
              </div>
            </div>

            <BookingsList rows={result.rows} />

            <BookingsPagination
              filters={filters}
              page={result.page}
              pageCount={result.pageCount}
              total={result.total}
              shown={result.rows.length}
            />
          </>
        )}
      </div>
    </div>
  );
}
