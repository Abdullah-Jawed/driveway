import { getCurrentUser } from "@/lib/auth";
import { UserMenu } from "@/components/layout/user-menu";
import { Skeleton } from "@/components/ui/skeleton";

/** Reads the session, so it always renders inside a Suspense boundary. */
export async function HeaderUser() {
  const user = await getCurrentUser();
  return <UserMenu displayName={user.displayName} email={user.email} />;
}

export function HeaderUserSkeleton() {
  return (
    <div className="flex items-center gap-2">
      <Skeleton className="size-9 rounded-full" />
      <Skeleton className="hidden h-4 w-24 lg:block" />
    </div>
  );
}
