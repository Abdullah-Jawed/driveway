import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { AddonRow, ServiceRow, TechnicianRow } from "@/types/database";

export const getServices = cache(async (): Promise<ServiceRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("services")
    .select("*")
    .eq("is_active", true)
    .order("sort_order")
    .order("name");

  if (error) throw new Error(`Could not load services: ${error.message}`);
  return data ?? [];
});

export const getAddons = cache(async (): Promise<AddonRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("addons")
    .select("*")
    .eq("is_active", true)
    .order("sort_order")
    .order("name");

  if (error) throw new Error(`Could not load add-ons: ${error.message}`);
  return data ?? [];
});

export const getTechnicians = cache(async (): Promise<TechnicianRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("technicians")
    .select("*")
    .eq("is_active", true)
    .order("name");

  if (error) throw new Error(`Could not load technicians: ${error.message}`);
  return data ?? [];
});

export const getSetting = cache(async <T,>(key: string, fallback: T): Promise<T> => {
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("value").eq("key", key).maybeSingle();
  return (data?.value as T) ?? fallback;
});

/**
 * Settings needs the hidden entries too — the booking form only ever sees the
 * active ones, so this is the one place the whole catalogue is read.
 */
export const getFullCatalog = cache(
  async (): Promise<{
    services: ServiceRow[];
    addons: AddonRow[];
    technicians: TechnicianRow[];
  }> => {
    const supabase = await createClient();

    const [services, addons, technicians] = await Promise.all([
      supabase.from("services").select("*").order("sort_order").order("name"),
      supabase.from("addons").select("*").order("sort_order").order("name"),
      supabase.from("technicians").select("*").order("name"),
    ]);

    const failed = [services.error, addons.error, technicians.error].find(Boolean);
    if (failed) throw new Error(`Could not load the catalogue: ${failed.message}`);

    return {
      services: services.data ?? [],
      addons: addons.data ?? [],
      technicians: technicians.data ?? [],
    };
  },
);
