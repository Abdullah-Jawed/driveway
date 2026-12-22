import { Suspense } from "react";

import { AccountCard } from "@/components/settings/account-card";
import { CatalogEditor } from "@/components/settings/catalog-editor";
import { CountriesEditor } from "@/components/settings/countries-editor";
import { ServiceAreasEditor } from "@/components/settings/service-areas";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth";
import { getFullCatalog } from "@/lib/queries/catalog";
import { getCountries, getCountryRows } from "@/lib/queries/countries";
import { currenciesInUse } from "@/lib/countries";
import { getCustomAreas, getLocationTree, getServiceAreas } from "@/lib/queries/locations";

export const metadata = { title: "Settings" };

async function SettingsPanels() {
  const [catalog, tree, areas, countries, countryRows, ownAreas, user] = await Promise.all([
    getFullCatalog(),
    getLocationTree(),
    getServiceAreas(),
    getCountries(),
    getCountryRows(),
    getCustomAreas(),
    getCurrentUser(),
  ]);

  const currencies = currenciesInUse(countries);

  return (
    <div className="reveal space-y-6">
      <CatalogEditor
        kind="services"
        title="Services"
        description="What goes in the Service field, with the price that fills in by itself for each currency."
        namePlaceholder="Interior + Exterior"
        currencies={currencies}
        items={catalog.services.map((service) => ({
          id: service.id,
          name: service.name,
          prices: service.prices ?? {},
          is_active: service.is_active,
        }))}
      />

      <CatalogEditor
        kind="addons"
        title="Add-ons"
        description="Extras that can be ticked on a booking. Leave a price at 0 to type it per job."
        namePlaceholder="Seats shampoo"
        currencies={currencies}
        items={catalog.addons.map((addon) => ({
          id: addon.id,
          name: addon.name,
          prices: addon.prices ?? {},
          is_active: addon.is_active,
        }))}
      />

      <CatalogEditor
        kind="technicians"
        title="Technicians"
        description="Who does the work. A hidden technician stays on their past bookings."
        namePlaceholder="Technician name"
        priced={false}
        withPhone
        items={catalog.technicians.map((technician) => ({
          id: technician.id,
          name: technician.name,
          phone: technician.phone ?? "",
          is_active: technician.is_active,
        }))}
      />

      <CountriesEditor countries={countryRows} ownAreas={ownAreas} />

      <ServiceAreasEditor tree={tree} areas={areas} />

      <AccountCard email={user.email} displayName={user.displayName} />
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="space-y-6">
      {[0, 1, 2].map((index) => (
        <div key={index} className="card-surface space-y-3 p-4 sm:p-5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3 w-64" />
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Services, add-ons, technicians and the places you work."
      />
      {/* Everything here reads the database, so it streams in behind Suspense. */}
      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsPanels />
      </Suspense>
    </div>
  );
}
