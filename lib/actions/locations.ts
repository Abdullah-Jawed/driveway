"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const newCitySchema = z.object({
  country: z.string().min(1),
  state: z.string().min(1),
  city: z.string().min(2).max(80),
});

export async function createCustomCityAction(input: {
  country: string;
  state: string;
  city: string;
}): Promise<{ error?: string }> {
  await requireUser();

  const parsed = newCitySchema.safeParse({
    country: input.country.trim(),
    state: input.state.trim(),
    city: input.city.trim().replace(/\s+/g, " "),
  });
  if (!parsed.success) return { error: "That city name does not look right." };

  const supabase = await createClient();

  // Inherit the timezone from a sibling city so "today" stays correct.
  const { data: sibling } = await supabase
    .from("locations")
    .select("timezone, country_code, state_code")
    .eq("country", parsed.data.country)
    .eq("state", parsed.data.state)
    .limit(1)
    .maybeSingle();

  const { error } = await supabase.from("locations").insert({
    country: parsed.data.country,
    country_code: sibling?.country_code ?? null,
    state: parsed.data.state,
    state_code: sibling?.state_code ?? null,
    city: parsed.data.city,
    timezone: sibling?.timezone ?? "Pacific/Auckland",
    is_custom: true,
  });

  if (error) {
    if (error.code === "23505") return { error: "That city is already in the list." };
    return { error: error.message };
  }

  revalidatePath("/bookings");
  revalidatePath("/settings");
  return {};
}
