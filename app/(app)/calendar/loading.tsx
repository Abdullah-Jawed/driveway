import { Skeleton } from "@/components/ui/skeleton";
import { CalendarSkeleton } from "@/components/skeletons";

export default function CalendarLoading() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-7 w-32" />
      <CalendarSkeleton />
    </div>
  );
}
