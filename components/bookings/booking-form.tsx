"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2, TriangleAlert } from "lucide-react";

import {
  AddonField,
  type AddonOption,
  type SelectedAddon,
} from "@/components/bookings/addon-field";
import { PasteMessage } from "@/components/bookings/paste-message";
import {
  DaySchedule,
  RepeatCustomerCard,
} from "@/components/bookings/form-helpers";
import { ChipGroup, type ChipOption } from "@/components/ui/chip-group";
import { ComboField } from "@/components/ui/combo-field";
import { DateField } from "@/components/ui/date-field";
import { TimeField } from "@/components/ui/time-field";
import { LocationPicker } from "@/components/locations/location-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CustomerMatch } from "@/lib/bookings/helpers";
import type { ParsedBooking } from "@/lib/bookings/parse-message";
import {
  createBookingAction,
  updateBookingAction,
} from "@/lib/actions/bookings";
import { currencySymbol, formatMoney, todayInTimezone } from "@/lib/format";
import { currencyFor, defaultTimeZone, findCountry, type Country } from "@/lib/countries";
import type { LocationTree, ServiceArea } from "@/lib/queries/locations";
import {
  bookingFormSchema,
  bookingTotal,
  CANCELLATION_REASONS,
  CANCELLATION_REASON_LABEL,
  JOB_STATUSES,
  JOB_STATUS_LABEL,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABEL,
  type BookingFormValues,
} from "@/lib/validation/booking";
import type { ServiceRow, TechnicianRow } from "@/types/database";

export type BookingFormProps = {
  tree: LocationTree;
  serviceAreas: ServiceArea[];
  countries: Country[];
  services: Pick<ServiceRow, "id" | "name" | "prices">[];
  addons: AddonOption[];
  technicians: Pick<TechnicianRow, "id" | "name">[];
  defaultValues: BookingFormValues;
  bookingId?: string;
  bookingNumber?: number;
};

const emptyToUndefined = (value: string) =>
  value.trim() === "" ? undefined : value;

const JOB_STATUS_OPTIONS: ChipOption<(typeof JOB_STATUSES)[number]>[] =
  JOB_STATUSES.map((status) => ({
    value: status,
    label: JOB_STATUS_LABEL[status],
    tone: status,
  }));

const PAYMENT_STATUS_OPTIONS: ChipOption<(typeof PAYMENT_STATUSES)[number]>[] =
  PAYMENT_STATUSES.map((status) => ({
    value: status,
    label: PAYMENT_STATUS_LABEL[status],
    tone: status,
  }));

const CANCELLATION_REASON_OPTIONS: ChipOption<
  (typeof CANCELLATION_REASONS)[number]
>[] = CANCELLATION_REASONS.map((reason) => ({
  value: reason,
  label: CANCELLATION_REASON_LABEL[reason].replace("Cancelled by", "By"),
  tone: "cancelled",
}));

export function BookingForm({
  tree,
  countries,
  serviceAreas,
  services,
  addons,
  technicians,
  defaultValues,
  bookingId,
  bookingNumber,
}: BookingFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors, isDirty },
  } = useForm<BookingFormValues>({
    resolver: zodResolver(bookingFormSchema),
    defaultValues,
    // `values` as well as `defaultValues`, and not by accident. The plain text
    // boxes are uncontrolled: the server renders them with no value attribute
    // and react-hook-form fills them in through the ref on mount — which React
    // 19 then undoes while hydrating, leaving every box blank on the edit and
    // duplicate pages. `values` re-applies them in an effect, after hydration,
    // and a deep-equality check in react-hook-form keeps it from clobbering
    // anything typed since.
    values: defaultValues,
    mode: "onSubmit",
  });

  // `useWatch` instead of `watch`: it is subscription-based, so the React
  // Compiler can still memoize this component.
  const country = useWatch({ control, name: "country" });
  const state = useWatch({ control, name: "state" });
  const city = useWatch({ control, name: "city" });
  const jobStatus = useWatch({ control, name: "job_status" });
  const servicePrice = useWatch({ control, name: "service_price" });
  const travelCharge = useWatch({ control, name: "travel_charge" });
  const selectedAddons = useWatch({ control, name: "addons" });
  const serviceName = useWatch({ control, name: "service_name" });
  const phone = useWatch({ control, name: "phone" });
  const bookingDate = useWatch({ control, name: "booking_date" });
  const bookingTime = useWatch({ control, name: "booking_time" });

  // Before a country is picked the form still has to price something, so it
  // shows the money of wherever we work most — the first country in Settings,
  // which is also where the suggested price came from.
  const currency = useMemo(
    () => currencyFor(countries, country) || countries[0]?.currency || "",
    [countries, country],
  );

  const timeZone = useMemo(() => {
    if (!country) return undefined;
    const fromCity =
      state && city
        ? tree.countries
            .find((entry) => entry.name === country)
            ?.states.find((entry) => entry.name === state)
            ?.cities.find((entry) => entry.name === city)?.timezone
        : undefined;
    return fromCity ?? findCountry(countries, country)?.timeZone;
  }, [tree, countries, country, state, city]);

  const total = bookingTotal({
    service_price: Number(servicePrice) || 0,
    travel_charge: Number(travelCharge) || 0,
    addons: selectedAddons ?? [],
  });

  // Warn before losing an unsaved booking.
  useEffect(() => {
    if (!isDirty) return;
    const handler = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  /** Fills the form from a customer's last booking. Only on their say-so. */
  const applyCustomer = (match: CustomerMatch) => {
    const fill = { shouldDirty: true, shouldValidate: true } as const;
    setValue("customer_name", match.customer_name, fill);
    setValue("vehicle", match.vehicle, fill);
    setValue("address", match.address, fill);
    setValue("country", match.country, fill);
    setValue("state", match.state, fill);
    setValue("city", match.city, fill);
    setValue("postcode", match.postcode ?? undefined, fill);
    toast.success(`Filled in from ${match.customer_name}'s last booking`);
  };

  /** Where a city sits: the places we work come first, then the full list. */
  const locateCity = (name: string) => {
    const needle = name.trim().toLowerCase();
    const area = serviceAreas.find((entry) => entry.city.toLowerCase() === needle);
    if (area) return area;
    for (const entry of tree.countries) {
      for (const stateNode of entry.states) {
        const match = stateNode.cities.find((item) => item.name.toLowerCase() === needle);
        if (match) return { country: entry.name, state: stateNode.name, city: match.name };
      }
    }
    return undefined;
  };

  /**
   * Fills the form from a pasted message. The message carries one price — the
   * total — while the form keeps it in parts, so known add-ons are priced from
   * the catalogue and taken off the top; whatever is left is the service.
   * Add-ons we do not sell are written into the notes rather than invented.
   */
  const applyParsed = (parsed: ParsedBooking) => {
    const fill = { shouldDirty: true, shouldValidate: true } as const;

    if (parsed.customer_name) setValue("customer_name", parsed.customer_name, fill);
    if (parsed.phone) setValue("phone", parsed.phone, fill);
    if (parsed.address) setValue("address", parsed.address, fill);
    if (parsed.postcode) setValue("postcode", parsed.postcode, fill);
    if (parsed.vehicle) setValue("vehicle", parsed.vehicle, fill);
    if (parsed.booking_date) setValue("booking_date", parsed.booking_date, fill);
    if (parsed.booking_time) setValue("booking_time", parsed.booking_time, fill);

    let nextCountry = country;
    if (parsed.city) {
      const place = locateCity(parsed.city);
      if (place) {
        nextCountry = place.country;
        setValue("country", place.country, fill);
        setValue("state", place.state, fill);
        setValue("city", place.city, fill);
      }
    }

    const nextCurrency = currencyFor(countries, nextCountry);

    if (parsed.service_name) {
      const service = services.find(
        (item) => item.name.toLowerCase() === parsed.service_name?.toLowerCase(),
      );
      if (service) setValue("service_name", service.name, fill);
    }

    const picked: { name: string; price: number }[] = [];
    const unknown: string[] = [];
    for (const name of parsed.addons ?? []) {
      const option = addons.find((item) => item.name.toLowerCase() === name.toLowerCase());
      if (option) {
        const price = option.prices?.[nextCurrency];
        picked.push({ name: option.name, price: Number(price) || 0 });
      } else {
        unknown.push(name);
      }
    }
    if (picked.length > 0) setValue("addons", picked, fill);

    if (parsed.price !== undefined) {
      const addonSum = picked.reduce((sum, addon) => sum + addon.price, 0);
      const rest = parsed.price - addonSum - (Number(travelCharge) || 0);
      setValue("service_price", Math.max(0, Math.round(rest * 100) / 100), fill);
    }

    const noteLines = [
      parsed.notes,
      unknown.length > 0 ? `From the message: ${unknown.join(", ")}` : null,
    ].filter(Boolean);
    if (noteLines.length > 0) setValue("notes", noteLines.join("\n"), fill);

    // Add-ons are priced per booking here, so the catalogue often holds 0 —
    // which means the message's single total cannot be split automatically.
    const unpriced = picked.filter((addon) => addon.price === 0).map((addon) => addon.name);
    toast.success(
      parsed.customer_name
        ? `Filled in from the message for ${parsed.customer_name}`
        : "Filled in from the message",
      unpriced.length > 0 && parsed.price !== undefined
        ? {
            description: `${unpriced.join(", ")} ${unpriced.length === 1 ? "has" : "have"} no set price — split the ${formatMoney(parsed.price, nextCurrency)} between the service and the add-${unpriced.length === 1 ? "on" : "ons"}.`,
            duration: 9000,
          }
        : undefined,
    );
  };

  const applyServiceDefaultPrice = (name: string, nextCountry = country) => {
    const service = services.find((item) => item.name === name);
    if (!service) return;
    const price = service.prices?.[currencyFor(countries, nextCountry)];
    setValue("service_price", Number(price) || 0, { shouldDirty: true });
  };

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      const result = bookingId
        ? await updateBookingAction(bookingId, values)
        : await createBookingAction(values);

      if (result.fieldErrors) {
        setFormError("Some fields need fixing — check the highlighted boxes.");
        return;
      }
      if (result.error) {
        setFormError(result.error);
        return;
      }

      toast.success(
        bookingId
          ? `Booking #${result.bookingNumber} updated`
          : `Booking #${result.bookingNumber} created`,
      );
      router.push(bookingId ? `/bookings/${bookingId}` : "/bookings");
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-6 pb-24 lg:pb-0">
      {/* ---------------- Customer ---------------- */}
      <section className="card-surface space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
            Customer
          </h2>
          {/* Editing an existing booking is not what a pasted message is for. */}
          {bookingId ? null : (
            <PasteMessage
              areas={serviceAreas}
              countries={countries}
              services={services.map((service) => service.name)}
              today={todayInTimezone(timeZone ?? defaultTimeZone(countries))}
              defaultCountry={country || countries[0]?.name || ""}
              onApply={applyParsed}
            />
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Customer name"
            error={errors.customer_name?.message}
            htmlFor="customer_name"
          >
            <Input
              id="customer_name"
              autoFocus
              autoComplete="name"
              placeholder="Slader Niue"
              className="h-12 rounded-xl"
              defaultValue={defaultValues.customer_name}
              {...register("customer_name")}
            />
          </Field>

          <Field label="Phone" error={errors.phone?.message} htmlFor="phone">
            <Input
              id="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="0275248512 or +1 432-553-0292"
              className="h-12 rounded-xl"
              defaultValue={defaultValues.phone}
              {...register("phone")}
            />
          </Field>
        </div>

        <RepeatCustomerCard
          phone={phone ?? ""}
          enabled={!bookingId}
          onApply={applyCustomer}
        />

        <Field
          label="Vehicle"
          error={errors.vehicle?.message}
          htmlFor="vehicle"
        >
          <Input
            id="vehicle"
            placeholder="2024 Toyota Tundra"
            className="h-12 rounded-xl"
            defaultValue={defaultValues.vehicle}
            {...register("vehicle")}
          />
        </Field>
      </section>

      {/* ---------------- Location ---------------- */}
      <section className="card-surface space-y-4 p-4 sm:p-5">
        <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
          Location
        </h2>

        <Field
          label="Address"
          error={errors.address?.message}
          htmlFor="address"
        >
          <Input
            id="address"
            autoComplete="street-address"
            placeholder="79 Avon Road, Clifton"
            className="h-12 rounded-xl"
            defaultValue={defaultValues.address}
            {...register("address")}
          />
        </Field>

        <LocationPicker
          tree={tree}
          serviceAreas={serviceAreas}
          value={{ country, state, city }}
          onChange={(next) => {
            const countryChanged = next.country !== country;
            setValue("country", next.country, { shouldDirty: true });
            setValue("state", next.state, { shouldDirty: true });
            setValue("city", next.city, { shouldDirty: true });
            // Prices are per currency, so a country switch re-applies the default.
            if (countryChanged && serviceName)
              applyServiceDefaultPrice(serviceName, next.country);
          }}
        />
        {errors.country || errors.state || errors.city ? (
          <p className="text-sm text-destructive">
            {errors.country?.message ??
              errors.state?.message ??
              errors.city?.message}
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="ZIP / Postcode"
            error={errors.postcode?.message}
            htmlFor="postcode"
          >
            <Input
              id="postcode"
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder="9812"
              className="h-12 rounded-xl"
              defaultValue={defaultValues.postcode ?? ""}
              {...register("postcode", { setValueAs: emptyToUndefined })}
            />
          </Field>
        </div>
      </section>

      {/* ---------------- Schedule ---------------- */}
      <section className="card-surface space-y-4 p-4 sm:p-5">
        <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
          Schedule
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Date"
            error={errors.booking_date?.message}
            htmlFor="booking_date"
          >
            <Controller
              control={control}
              name="booking_date"
              render={({ field }) => (
                <DateField
                  id="booking_date"
                  value={field.value}
                  onChange={field.onChange}
                  timeZone={timeZone}
                />
              )}
            />
          </Field>

          <Field
            label="Time"
            error={errors.booking_time?.message}
            htmlFor="booking_time"
          >
            <Controller
              control={control}
              name="booking_time"
              render={({ field }) => (
                <TimeField
                  id="booking_time"
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          </Field>
        </div>

        {technicians.length > 0 ? (
          <Field label="Technician (optional)" htmlFor="assigned_technician_id">
            <Controller
              control={control}
              name="assigned_technician_id"
              render={({ field }) => (
                <ComboField
                  id="assigned_technician_id"
                  placeholder="Unassigned"
                  searchPlaceholder="Search technician..."
                  emptyText="No technician found."
                  options={technicians.map((technician) => ({
                    value: technician.id,
                    label: technician.name,
                  }))}
                  value={field.value ?? null}
                  onSelect={(option) => field.onChange(option.value)}
                  onClear={() => field.onChange(null)}
                />
              )}
            />
          </Field>
        ) : null}

        <DaySchedule
          date={bookingDate ?? ""}
          time={bookingTime ?? ""}
          excludeId={bookingId}
        />
      </section>

      {/* ---------------- Service and price ---------------- */}
      <section className="card-surface space-y-4 p-4 sm:p-5">
        <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
          Service &amp; price
        </h2>

        <Field
          label="Service"
          error={errors.service_name?.message}
          htmlFor="service_name"
        >
          <Controller
            control={control}
            name="service_name"
            render={({ field }) => (
              <ComboField
                id="service_name"
                placeholder="Pick a service"
                searchPlaceholder="Search service..."
                emptyText="No service found."
                clearable={false}
                options={services.map((service) => ({
                  value: service.name,
                  label: service.name,
                }))}
                value={field.value ?? null}
                onSelect={(option) => {
                  field.onChange(option.value);
                  applyServiceDefaultPrice(option.value);
                }}
                onClear={() => field.onChange("")}
              />
            )}
          />
        </Field>

        <div className="space-y-2">
          <Label>Add-ons</Label>
          <Controller
            control={control}
            name="addons"
            render={({ field }) => (
              <AddonField
                options={addons}
                value={(field.value ?? []) as SelectedAddon[]}
                onChange={field.onChange}
                currency={currency}
              />
            )}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={`Service price (${currency})`}
            error={errors.service_price?.message}
            htmlFor="service_price"
          >
            <MoneyInput
              id="service_price"
              currency={currency}
              defaultValue={defaultValues.service_price}
              {...register("service_price", { valueAsNumber: true })}
            />
          </Field>

          <Field
            label={`Travel charge (${currency})`}
            error={errors.travel_charge?.message}
            htmlFor="travel_charge"
          >
            <MoneyInput
              id="travel_charge"
              currency={currency}
              defaultValue={defaultValues.travel_charge}
              {...register("travel_charge", { valueAsNumber: true })}
            />
          </Field>
        </div>

        <div className="flex items-center justify-between rounded-xl bg-brand-50 px-4 py-3.5">
          <span className="text-sm font-medium text-brand-800">Total</span>
          <span className="text-xl font-semibold text-brand-800">
            {formatMoney(total, currency)}{" "}
            <span className="text-sm font-medium text-brand-700">
              {currency}
            </span>
          </span>
        </div>
      </section>

      {/* ---------------- Status ---------------- */}
      <section className="card-surface space-y-4 p-4 sm:p-5">
        <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
          Status
        </h2>

        <div className="space-y-5">
          <div className="space-y-2.5">
            <Label>Job status</Label>
            <Controller
              control={control}
              name="job_status"
              render={({ field }) => (
                <ChipGroup
                  name="job_status"
                  label="Job status"
                  options={JOB_STATUS_OPTIONS}
                  value={field.value}
                  onChange={(next) => {
                    field.onChange(next);
                    if (next !== "cancelled") {
                      setValue("cancellation_reason", null, {
                        shouldDirty: true,
                      });
                    }
                  }}
                />
              )}
            />
          </div>

          <div className="space-y-2.5">
            <Label>Payment status</Label>
            <Controller
              control={control}
              name="payment_status"
              render={({ field }) => (
                <ChipGroup
                  name="payment_status"
                  label="Payment status"
                  options={PAYMENT_STATUS_OPTIONS}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          </div>
        </div>

        {/* Only a cancelled job carries a reason — enforced here and in the database. */}
        {jobStatus === "cancelled" ? (
          <div className="space-y-2.5 rounded-xl border border-status-cancelled-bg bg-status-cancelled-bg/40 p-4">
            <Label>
              Cancellation reason <span className="text-destructive">*</span>
            </Label>
            <Controller
              control={control}
              name="cancellation_reason"
              render={({ field }) => (
                <ChipGroup
                  name="cancellation_reason"
                  label="Cancellation reason"
                  options={CANCELLATION_REASON_OPTIONS}
                  value={field.value ?? null}
                  onChange={field.onChange}
                />
              )}
            />
            {errors.cancellation_reason?.message ? (
              <p className="text-sm text-destructive">
                {errors.cancellation_reason.message}
              </p>
            ) : null}
          </div>
        ) : null}

        <Field label="Notes" htmlFor="notes">
          <Textarea
            id="notes"
            rows={3}
            placeholder="Gate code, dog on site, payment arrangement…"
            className="rounded-xl"
            defaultValue={defaultValues.notes ?? ""}
            {...register("notes", { setValueAs: emptyToUndefined })}
          />
        </Field>
      </section>

      {formError ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          {formError}
        </p>
      ) : null}

      {/* Mobile: a real action bar parked above the tab bar. Desktop: inline. */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 flex gap-3 border-t border-border bg-white/95 px-4 py-3 backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <Button
          type="submit"
          disabled={pending}
          className="h-12 flex-1 rounded-xl text-[15px] lg:flex-none lg:px-8"
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          {bookingId ? "Save changes" : "Create booking"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => router.back()}
          disabled={pending}
          className="h-12 rounded-xl bg-white px-6 text-[15px]"
        >
          Cancel
        </Button>
      </div>

      {bookingNumber ? (
        <p className="text-xs text-muted-foreground">
          Booking #{bookingNumber}
        </p>
      ) : null}
    </form>
  );
}

function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={htmlFor}>{label}</Label>
        {hint ? (
          <span className="text-xs font-medium text-brand-700">{hint}</span>
        ) : null}
      </div>
      {children}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

function MoneyInput({
  id,
  currency,
  ref,
  ...props
}: React.ComponentProps<"input"> & { currency: string }) {
  return (
    <div className="relative">
      <span className="absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
        {currencySymbol(currency)}
      </span>
      <Input
        id={id}
        ref={ref}
        type="number"
        inputMode="decimal"
        min={0}
        step="1"
        className="h-12 rounded-xl pl-7"
        {...props}
      />
    </div>
  );
}
