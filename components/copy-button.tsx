"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Clipboard API where it exists, hidden textarea where it does not (older mobile). */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path below.
  }

  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function CopyButton({
  text,
  label = "Copy details",
  copiedLabel = "Copied",
  toastMessage = "Copied to clipboard",
  variant = "outline",
  size = "default",
  className,
  icon,
}: {
  text: string;
  label?: string;
  copiedLabel?: string;
  toastMessage?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
  icon?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={cn("gap-2", className)}
      onClick={async () => {
        const ok = await copyText(text);
        if (!ok) {
          toast.error("Could not copy — select the text and copy it manually");
          return;
        }
        setCopied(true);
        toast.success(toastMessage);
        window.setTimeout(() => setCopied(false), 1600);
      }}
    >
      {copied ? <Check className="size-4" /> : (icon ?? <Copy className="size-4" />)}
      {copied ? copiedLabel : label}
    </Button>
  );
}
