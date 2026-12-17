import { Skeleton } from "@/components/ui/skeleton";
import { BookingsListSkeleton } from "@/components/skeletons";

export default function BookingsLoading() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-7 w-36" />
      <Skeleton className="h-12 w-full rounded-xl" />
      <BookingsListSkeleton />
    </div>
  );
}
