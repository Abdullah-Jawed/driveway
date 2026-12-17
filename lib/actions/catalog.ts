"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ServiceArea } from "@/lib/queries/locations";

export type CatalogKind = "services" | "addons" | "technicians";

export type CatalogResult = { ok?: boolean; error?: string };

/**
 * Settings writes. Nothing here is ever deleted outright: a service name lives
 * on every booking that used it, and a technician is referenced by their jobs,
 * so "remove" means "stop offering it" — the history stays readable.
 */

const rowSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, "Name is required").max(80),
  price_nzd: z.number().min(0).max(100000).optional(),
  price_usd: z.number().min(0).max(100000).optional(),
  phone: z.string().trim().max(40).optional(),
  is_active: z.boolean(),
  sort_order: z.number().int().min(0).max(999).optional(),
});

export type CatalogRowInput = z.input<typeof rowSchema>;

function revalidateCatalog() {
  revalidatePath("/settings");
  revalidatePath("/bookings/new");
  revalidatePath("/bookings");
  revalidatePath("/");
}

/**
 * Each table is written through its own call: the three have different price
 * columns, and a dynamic table name would leave the payload untyped.
 */
type Client = Awaited<ReturnType<typeof createClient>>;

async function writeRow(
  supabase: Client,
  kind: CatalogKind,
  row: z.output<typeof rowSchema>,
  index: number,
) {
  if (kind === "technicians") {
    const payload = {
      name: row.name,
      phone: row.phone?.trim() ? row.phone.trim() : null,
      is_active: row.is_active,
    };
    return row.id
      ? (await supabase.from("technicians").update(payload).eq("id", row.id)).error
      : (await supabase.from("technicians").insert(payload)).error;
  }

  if (kind === "services") {
    const payload = {
      name: row.name,
      is_active: row.is_active,
      sort_order: row.sort_order ?? index,
      default_price_nzd: row.price_nzd ?? 0,
      default_price_usd: row.price_usd ?? 0,
    };
    return row.id
      ? (await supabase.from("services").update(payload).eq("id", row.id)).error
      : (await supabase.from("services").insert(payload)).error;
  }

  const payload = {
    name: row.name,
    is_active: row.is_active,
    sort_order: row.sort_order ?? index,
    price_nzd: row.price_nzd ?? 0,
    price_usd: row.price_usd ?? 0,
  };
  return row.id
    ? (await supabase.from("addons").update(payload).eq("id", row.id)).error
    : (await supabase.from("addons").insert(payload)).error;
}

export async function saveCatalogAction(
  kind: CatalogKind,
  rows: CatalogRowInput[],
): Promise<CatalogResult> {
  await requireUser();

  const parsed = z.array(rowSchema).max(100).safeParse(rows);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Those values do not look right." };
  }

  const names = new Set<string>();
  for (const row of parsed.data) {
    const key = row.name.toLowerCase();
    if (names.has(key)) return { error: `"${row.name}" is in the list twice.` };
    names.add(key);
  }

  const supabase = await createClient();

  for (const [index, row] of parsed.data.entries()) {
    const error = await writeRow(supabase, kind, row, index);
    if (error) {
      if (error.code === "23505") return { error: `"${row.name}" already exists.` };
      return { error: error.message };
    }
  }

  revalidateCatalog();
  return { ok: true };
}

/** Hides an entry from the booking form without touching past bookings. */
export async function setCatalogActiveAction(
  kind: CatalogKind,
  id: string,
  isActive: boolean,
): Promise<CatalogResult> {
  await requireUser();

  const supabase = await createClient();
  const error =
    kind === "services"
      ? (await supabase.from("services").update({ is_active: isActive }).eq("id", id)).error
      : kind === "addons"
        ? (await supabase.from("addons").update({ is_active: isActive }).eq("id", id)).error
        : (await supabase.from("technicians").update({ is_active: isActive }).eq("id", id)).error;

  if (error) return { error: error.message };

  revalidateCatalog();
  return { ok: true };
}

const areaSchema = z.object({
  country: z.string().trim().min(1),
  state: z.string().trim().min(1),
  city: z.string().trim().min(1),
});

/**
 * The places we work. They steer the dropdown order and the dashboard's
 * timezones; every city ever booked still shows up on its own.
 */
export async function saveServiceAreasAction(areas: ServiceArea[]): Promise<CatalogResult> {
  await requireUser();

  const parsed = z.array(areaSchema).max(100).safeParse(areas);
  if (!parsed.success) return { error: "That service area does not look right." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("app_settings")
    .upsert({ key: "service_areas", value: parsed.data }, { onConflict: "key" });

  if (error) return { error: error.message };

  revalidateCatalog();
  revalidatePath("/calendar");
  return { ok: true };
}

export async function updateDisplayNameAction(name: string): Promise<CatalogResult> {
  const user = await requireUser();

  const parsed = z.string().trim().min(2).max(60).safeParse(name);
  if (!parsed.success) return { error: "Use a name between 2 and 60 characters." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: parsed.data })
    .eq("id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/settings");
  revalidatePath("/", "layout");
  return { ok: true };
}
