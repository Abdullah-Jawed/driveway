"use client";

import { useState, useTransition } from "react";
import { Loader2, MapPin, Plus, Save, X } from "lucide-react";
import { toast } from "sonner";

import { LocationPicker } from "@/components/locations/location-picker";
import { Button } from "@/components/ui/button";
import { saveServiceAreasAction } from "@/lib/actions/catalog";
import type { LocationTree, ServiceArea } from "@/lib/queries/locations";

/**
 * The cities the business actually works in. They sit at the top of the
 * booking form's pickers and decide which countries the dashboard and the
 * calendar group by — so adding a new town is a two-click job, not a code change.
 */
export function ServiceAreasEditor({
  tree,
  areas,
}: {
  tree: LocationTree;
  areas: ServiceArea[];
}) {
  const [rows, setRows] = useState<ServiceArea[]>(areas);
  const [draft, setDraft] = useState<{ country: string; state: string; city: string }>({
    country: "",
    state: "",
    city: "",
  });
  const [pending, startTransition] = useTransition();
  const [dirty, setDirty] = useState(false);

  const add = () => {
    if (!draft.country || !draft.state || !draft.city) {
      toast.error("Pick a country, state and city first");
      return;
    }
    const exists = rows.some(
      (row) =>
        row.country === draft.country && row.state === draft.state && row.city === draft.city,
    );
    if (exists) {
      toast.error(`${draft.city} is already a service area`);
      return;
    }

    setRows((current) => [...current, { ...draft }]);
    setDraft({ country: "", state: "", city: "" });
    setDirty(true);
  };

  const remove = (index: number) => {
    setRows((current) => current.filter((_, i) => i !== index));
    setDirty(true);
  };

  const save = () => {
    startTransition(async () => {
      const result = await saveServiceAreasAction(rows);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      setDirty(false);
      toast.success("Service areas saved");
    });
  };

  return (
    <section className="card-surface space-y-4 p-4 sm:p-5">
      <header>
        <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
          Service areas
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Where you work today. These come first in the booking form, and every city you have ever
          booked stays searchable underneath.
        </p>
      </header>

      {rows.length === 0 ? (
        <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-muted-foreground">
          No service areas pinned yet.
        </p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {rows.map((row, index) => (
            <li
              key={`${row.country}-${row.state}-${row.city}`}
              className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-white px-3 py-2 text-sm"
            >
              <MapPin className="size-4 text-brand-600" aria-hidden />
              <span>
                <span className="font-medium text-slate-900">{row.city}</span>
                <span className="text-muted-foreground"> · {row.state}, {row.country}</span>
              </span>
              <button
                type="button"
                onClick={() => remove(index)}
                className="flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
                aria-label={`Remove ${row.city}`}
              >
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-3 rounded-xl border border-dashed border-border p-3">
        <p className="text-sm font-medium text-slate-700">Add an area</p>
        <LocationPicker
          tree={tree}
          serviceAreas={rows}
          value={draft}
          onChange={(value) =>
            setDraft({ country: value.country, state: value.state, city: value.city })
          }
          idPrefix="service-area"
        />
        <Button type="button" variant="outline" className="h-11 gap-2 rounded-xl" onClick={add}>
          <Plus className="size-4" />
          Add to the list
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" className="h-11 gap-2 rounded-xl" onClick={save} disabled={pending || !dirty}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          Save changes
        </Button>
        {dirty ? <span className="text-xs text-muted-foreground">Unsaved changes</span> : null}
      </div>
    </section>
  );
}
