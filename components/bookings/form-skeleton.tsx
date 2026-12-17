import { Skeleton } from "@/components/ui/skeleton";

export function FormSkeleton() {
  return (
    <div className="space-y-6">
      {[2, 3, 2, 3].map((rows, section) => (
        <div key={section} className="card-surface space-y-4 p-4 sm:p-5">
          <Skeleton className="h-3.5 w-28" />
          {Array.from({ length: rows }).map((_, row) => (
            <div key={row} className="space-y-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-12 w-full rounded-xl" />
            </div>
          ))}
        </div>
      ))}
      <Skeleton className="h-12 w-full rounded-xl lg:w-40" />
    </div>
  );
}
