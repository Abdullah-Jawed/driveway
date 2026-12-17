import { Suspense } from "react";
import Link from "next/link";
import { Users } from "lucide-react";

import { CustomerFilterBar } from "@/components/customers/customer-filters";
import { CustomersList } from "@/components/customers/customers-list";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { TableSkeleton } from "@/components/skeletons";
import { listCustomers, parseCustomerFilters } from "@/lib/queries/customers";

export const metadata = { title: "Customers" };

async function CustomerDirectory({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const flat: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(params)) {
    flat[key] = Array.isArray(value) ? value[0] : value;
  }

  const filters = parseCustomerFilters(flat);
  const { customers, total, countries } = await listCustomers(filters);

  if (total === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No customers yet"
        description="Every booking adds its customer here, grouped by phone number."
        action={
          <Button asChild>
            <Link href="/bookings/new">New booking</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <CustomerFilterBar filters={filters} countries={countries} />

      {/* The filter bar above keeps still; only the list it produced fades in. */}
      <div className="reveal space-y-4">
        <p className="text-sm text-muted-foreground">
          {customers.length === total
            ? `${total} ${total === 1 ? "customer" : "customers"}`
            : `${customers.length} of ${total} customers`}
        </p>

        <CustomersList customers={customers} />
      </div>
    </div>
  );
}

export default function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        description="Built from the bookings themselves, grouped by phone number."
      />
      {/* The list depends on searchParams, so it streams in behind Suspense. */}
      <Suspense fallback={<TableSkeleton rows={6} cols={5} />}>
        <CustomerDirectory searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
