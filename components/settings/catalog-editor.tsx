"use client";

import { useState, useTransition } from "react";
import { Eye, EyeOff, Loader2, Plus, Save } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  saveCatalogAction,
  setCatalogActiveAction,
  type CatalogKind,
} from "@/lib/actions/catalog";
import { cn } from "@/lib/utils";

export type CatalogItem = {
  id?: string;
  name: string;
  price_nzd?: number;
  price_usd?: number;
  phone?: string;
  is_active: boolean;
};

/**
 * One editor for services, add-ons and technicians: the same list of rows with
 * or without prices. Edits stay local until "Save changes", so a half-typed
 * price never reaches the database.
 */
export function CatalogEditor({
  kind,
  title,
  description,
  items,
  priced = true,
  withPhone = false,
  namePlaceholder,
}: {
  kind: CatalogKind;
  title: string;
  description: string;
  items: CatalogItem[];
  priced?: boolean;
  withPhone?: boolean;
  namePlaceholder: string;
}) {
  const [rows, setRows] = useState<CatalogItem[]>(items);
  const [pending, startTransition] = useTransition();
  const [dirty, setDirty] = useState(false);

  const update = (index: number, patch: Partial<CatalogItem>) => {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    setDirty(true);
  };

  const addRow = () => {
    setRows((current) => [
      ...current,
      { name: "", price_nzd: 0, price_usd: 0, phone: "", is_active: true },
    ]);
    setDirty(true);
  };

  const save = () => {
    const payload = rows
      .filter((row) => row.name.trim().length > 0)
      .map((row) => ({
        id: row.id,
        name: row.name.trim(),
        price_nzd: priced ? Number(row.price_nzd) || 0 : undefined,
        price_usd: priced ? Number(row.price_usd) || 0 : undefined,
        phone: withPhone ? row.phone : undefined,
        is_active: row.is_active,
      }));

    startTransition(async () => {
      const result = await saveCatalogAction(kind, payload);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      setDirty(false);
      toast.success(`${title} saved`);
    });
  };

  const toggle = (index: number) => {
    const row = rows[index];
    const next = !row.is_active;

    // A row that has never been saved just flips locally.
    if (!row.id) {
      update(index, { is_active: next });
      return;
    }

    startTransition(async () => {
      const result = await setCatalogActiveAction(kind, row.id as string, next);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      setRows((current) => current.map((item, i) => (i === index ? { ...item, is_active: next } : item)));
      toast.success(next ? `${row.name} is back on the form` : `${row.name} is hidden from the form`);
    });
  };

  return (
    <section className="card-surface space-y-4 p-4 sm:p-5">
      <header>
        <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </header>

      <ul className="space-y-3">
        {rows.map((row, index) => (
          <li
            key={row.id ?? `new-${index}`}
            className={cn(
              "rounded-xl border border-border p-3",
              row.is_active ? "bg-white" : "bg-slate-50",
            )}
          >
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor={`${kind}-name-${index}`} className="text-xs">
                    Name
                  </Label>
                  <Input
                    id={`${kind}-name-${index}`}
                    value={row.name}
                    onChange={(event) => update(index, { name: event.target.value })}
                    placeholder={namePlaceholder}
                    className="h-11 rounded-xl"
                  />
                </div>

                {withPhone ? (
                  <div className="space-y-1.5">
                    <Label htmlFor={`${kind}-phone-${index}`} className="text-xs">
                      Phone
                    </Label>
                    <Input
                      id={`${kind}-phone-${index}`}
                      value={row.phone ?? ""}
                      onChange={(event) => update(index, { phone: event.target.value })}
                      placeholder="0275248512"
                      inputMode="tel"
                      className="h-11 rounded-xl"
                    />
                  </div>
                ) : null}

                {priced ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor={`${kind}-nzd-${index}`} className="text-xs">
                        NZD
                      </Label>
                      <Input
                        id={`${kind}-nzd-${index}`}
                        type="number"
                        min={0}
                        step="1"
                        inputMode="decimal"
                        value={row.price_nzd ?? 0}
                        onChange={(event) => update(index, { price_nzd: Number(event.target.value) })}
                        className="h-11 rounded-xl"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`${kind}-usd-${index}`} className="text-xs">
                        USD
                      </Label>
                      <Input
                        id={`${kind}-usd-${index}`}
                        type="number"
                        min={0}
                        step="1"
                        inputMode="decimal"
                        value={row.price_usd ?? 0}
                        onChange={(event) => update(index, { price_usd: Number(event.target.value) })}
                        className="h-11 rounded-xl"
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="flex items-end justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 gap-2 rounded-xl text-muted-foreground"
                  onClick={() => toggle(index)}
                  disabled={pending}
                >
                  {row.is_active ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                  <span className="sm:sr-only lg:not-sr-only">
                    {row.is_active ? "On the form" : "Hidden"}
                  </span>
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" className="h-11 gap-2 rounded-xl" onClick={addRow}>
          <Plus className="size-4" />
          Add
        </Button>
        <Button type="button" className="h-11 gap-2 rounded-xl" onClick={save} disabled={pending || !dirty}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          Save changes
        </Button>
        {dirty ? <span className="text-xs text-muted-foreground">Unsaved changes</span> : null}
      </div>
    </section>
  );
}
