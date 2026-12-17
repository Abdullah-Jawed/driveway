import { Logo } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/skeleton";

/** Placeholders for the shell pieces that read the current pathname. */

export function SidebarSkeleton() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-sidebar lg:flex">
      <div className="flex h-16 items-center px-5">
        <Logo />
      </div>
      <div className="px-4 pb-4">
        <Skeleton className="h-11 w-full rounded-xl" />
      </div>
      <div className="space-y-1 px-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-11 w-full rounded-xl" />
        ))}
      </div>
    </aside>
  );
}

export function HeaderSkeleton() {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-white/90 px-4 backdrop-blur lg:px-8">
      <div className="lg:hidden">
        <Logo showWordmark={false} />
      </div>
      <Skeleton className="h-5 w-32" />
      <div className="ml-auto flex items-center gap-2">
        <Skeleton className="size-9 rounded-full" />
      </div>
    </header>
  );
}

export function MobileNavSkeleton() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <div className="grid h-16 grid-cols-5 items-center px-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="mx-auto h-9 w-12 rounded-lg" />
        ))}
      </div>
    </nav>
  );
}
