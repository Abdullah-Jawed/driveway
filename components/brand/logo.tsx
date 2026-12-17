import Image from "next/image";

import { cn } from "@/lib/utils";

import markSrc from "@/public/brand/logo-mark.png";
import lockupSrc from "@/public/brand/logo-full.png";

/**
 * The business's own mark: the tyre, the rim and the shine.
 * Imported as a static asset so Next knows its size and never shifts the
 * layout while it loads, and `priority` because it sits in the first paint.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <Image
      src={markSrc}
      alt=""
      aria-hidden
      priority
      sizes="64px"
      className={cn("size-8 w-auto object-contain", className)}
    />
  );
}

/** Mark over the wordmark — the full lockup, for the sign-in screen. */
export function LogoLockup({ className }: { className?: string }) {
  return (
    <Image
      src={lockupSrc}
      alt="Driveway Detailing"
      priority
      sizes="(max-width: 640px) 220px, 260px"
      className={cn("h-auto w-[220px] object-contain", className)}
    />
  );
}

export function Logo({
  className,
  showWordmark = true,
}: {
  className?: string;
  showWordmark?: boolean;
}) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      {showWordmark ? (
        <span className="flex flex-col leading-none">
          <span className="text-[15px] font-semibold tracking-tight text-slate-900">
            Driveway Detail
          </span>
          <span className="mt-0.5 text-[11px] font-medium text-muted-foreground">
            Booking dashboard
          </span>
        </span>
      ) : null}
    </span>
  );
}
