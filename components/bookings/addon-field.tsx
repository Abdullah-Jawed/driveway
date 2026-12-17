"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CurrencyCode } from "@/types/database";
import { CURRENCY_SYMBOL } from "@/lib/format";

export type AddonOption = { id: string; name: string; price_nzd: number; price_usd: number };
export type SelectedAddon = { name: string; price: number };

export function AddonField({
  options,
  value,
  onChange,
  currency,
}: {
  options: AddonOption[];
  value: SelectedAddon[];
  onChange: (next: SelectedAddon[]) => void;
  currency: CurrencyCode;
}) {
  const toggle = (option: AddonOption, checked: boolean) => {
    if (checked) {
      const defaultPrice = currency === "NZD" ? option.price_nzd : option.price_usd;
      onChange([...value, { name: option.name, price: Number(defaultPrice) || 0 }]);
    } else {
      onChange(value.filter((addon) => addon.name !== option.name));
    }
  };

  const setPrice = (name: string, price: number) => {
    onChange(value.map((addon) => (addon.name === name ? { ...addon, price } : addon)));
  };

  if (options.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No add-ons yet — add them in Settings.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {options.map((option) => {
        const selected = value.find((addon) => addon.name === option.name);
        const inputId = `addon-${option.id}`;
        return (
          <div
            key={option.id}
            className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5"
          >
            <Checkbox
              id={inputId}
              checked={Boolean(selected)}
              onCheckedChange={(checked) => toggle(option, checked === true)}
              className="size-5"
            />
            <Label htmlFor={inputId} className="flex-1 cursor-pointer text-[15px] font-normal">
              {option.name}
            </Label>
            {selected ? (
              <div className="relative w-28">
                <span className="absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                  {CURRENCY_SYMBOL[currency]}
                </span>
                <Input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="1"
                  aria-label={`${option.name} price`}
                  value={selected.price}
                  onChange={(event) => setPrice(option.name, Number(event.target.value) || 0)}
                  className="h-10 rounded-lg pl-7 text-right"
                />
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
