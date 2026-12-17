import { Skeleton } from "@/components/ui/skeleton";
import { ListRowsSkeleton } from "@/components/skeletons";

export default function SettingsLoading() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-7 w-28" />
      <div className="card-surface p-5">
        <ListRowsSkeleton rows={4} />
      </div>
    </div>
  );
}
