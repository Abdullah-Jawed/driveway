import { Skeleton } from "@/components/ui/skeleton";
import { FormSkeleton } from "@/components/bookings/form-skeleton";

export default function NewBookingLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-7 w-44" />
      <FormSkeleton />
    </div>
  );
}
