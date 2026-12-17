import { Suspense } from "react";

import { LogoLockup } from "@/components/brand/logo";
import { LoginForm } from "@/components/auth/login-form";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = { title: "Log in" };

/** Reads `?next=`, so it streams in behind the boundary below. */
async function LoginFormWithRedirect({
  searchParams,
}: {
  searchParams: PageProps<"/login">["searchParams"];
}) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  return <LoginForm next={next} />;
}

function LoginFormSkeleton() {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-12" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-20" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </div>
      <Skeleton className="h-12 w-full rounded-xl" />
    </div>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,var(--brand-100),var(--brand-50)_45%,#ffffff_75%)] px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex justify-center">
          {/* The sign-in screen is the one place with room for the full lockup. */}
          <LogoLockup />
        </div>

        <div className="card-surface mt-7 p-6 sm:p-7">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Welcome back</h1>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">
            Log in to manage your bookings.
          </p>
          <Suspense fallback={<LoginFormSkeleton />}>
            <LoginFormWithRedirect searchParams={searchParams} />
          </Suspense>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Private dashboard · access is by invitation only
        </p>
      </div>
    </div>
  );
}
