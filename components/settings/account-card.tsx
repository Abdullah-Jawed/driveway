"use client";

import { useState, useTransition } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateDisplayNameAction } from "@/lib/actions/catalog";

/**
 * The only account setting that belongs to the app: what to call you.
 * Email and password live in Supabase, where the two of you created them.
 */
export function AccountCard({
  email,
  displayName,
}: {
  email: string;
  displayName: string;
}) {
  const [name, setName] = useState(displayName);
  const [pending, startTransition] = useTransition();

  const save = () => {
    startTransition(async () => {
      const result = await updateDisplayNameAction(name);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Name saved");
    });
  };

  return (
    <section className="card-surface space-y-4 p-4 sm:p-5">
      <header>
        <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">Account</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Signed in as {email}. Passwords and new users are managed in Supabase.
        </p>
      </header>

      <div className="grid gap-3 sm:max-w-sm">
        <div className="space-y-1.5">
          <Label htmlFor="display-name">Display name</Label>
          <Input
            id="display-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-11 rounded-xl"
            placeholder="Your name"
          />
        </div>
        <Button
          type="button"
          className="h-11 gap-2 rounded-xl sm:w-fit"
          onClick={save}
          disabled={pending || name.trim() === displayName}
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          Save name
        </Button>
      </div>
    </section>
  );
}
