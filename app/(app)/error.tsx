"use client";

import { useEffect } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/40 px-6 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-amber-50">
        <TriangleAlert className="size-6 text-amber-600" />
      </span>
      <p className="mt-4 text-base font-semibold text-slate-900">Something went wrong</p>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
        This page could not load. Try again — if it keeps failing, check the Supabase connection.
      </p>
      {error.digest ? (
        <p className="mt-2 font-mono text-[11px] text-slate-400">ref: {error.digest}</p>
      ) : null}
      <Button onClick={reset} className="mt-5 h-11 gap-2 rounded-xl">
        <RefreshCw className="size-4" />
        Try again
      </Button>
    </div>
  );
}
