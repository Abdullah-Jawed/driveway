import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { filtersToQuery, type BookingFilters } from "@/lib/bookings/filters";
import { cn } from "@/lib/utils";

export function BookingsPagination({
  filters,
  page,
  pageCount,
  total,
  shown,
}: {
  filters: BookingFilters;
  page: number;
  pageCount: number;
  total: number;
  shown: number;
}) {
  if (pageCount <= 1) {
    return (
      <p className="text-sm text-muted-foreground">
        {total} {total === 1 ? "booking" : "bookings"}
      </p>
    );
  }

  const href = (nextPage: number) => {
    const query = filtersToQuery({ ...filters, page: nextPage });
    return query ? `/bookings?${query}` : "/bookings";
  };

  const first = (page - 1) * 25 + 1;

  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">
        {first}–{first + shown - 1} of {total}
      </p>
      <div className="flex gap-2">
        <PageLink href={href(page - 1)} disabled={page <= 1} label="Previous">
          <ChevronLeft className="size-4" />
          Previous
        </PageLink>
        <PageLink href={href(page + 1)} disabled={page >= pageCount} label="Next">
          Next
          <ChevronRight className="size-4" />
        </PageLink>
      </div>
    </div>
  );
}

function PageLink({
  href,
  disabled,
  label,
  children,
}: {
  href: string;
  disabled: boolean;
  label: string;
  children: React.ReactNode;
}) {
  const className = cn(
    buttonVariants({ variant: "outline" }),
    "h-10 gap-1 rounded-xl",
    disabled && "pointer-events-none opacity-50",
  );

  if (disabled) {
    return (
      <span className={className} aria-disabled aria-label={label}>
        {children}
      </span>
    );
  }

  return (
    <Link href={href} scroll={false} className={className} aria-label={label}>
      {children}
    </Link>
  );
}
