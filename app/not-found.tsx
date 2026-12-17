import Link from "next/link";
import { Compass } from "lucide-react";

import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo />
      <span className="flex size-12 items-center justify-center rounded-full bg-brand-50">
        <Compass className="size-6 text-brand-600" />
      </span>
      <div>
        <p className="text-lg font-semibold text-slate-900">Page not found</p>
        <p className="mt-1.5 text-sm text-muted-foreground">
          That page does not exist in the dashboard.
        </p>
      </div>
      <Button asChild className="h-11 rounded-xl">
        <Link href="/">Back to dashboard</Link>
      </Button>
    </div>
  );
}
