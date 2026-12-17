import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/server";
import type { ProfileRow } from "@/types/database";

/**
 * Data Access Layer for the session. Everything that needs the current user
 * goes through here, so authorisation lives in one place.
 * `cache()` dedupes the lookup within a single request.
 */
export const getSessionUser = cache(async (): Promise<User | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

/** Use inside a Suspense boundary; sends signed-out visitors to /login. */
export async function requireUser(): Promise<User> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export type CurrentUser = {
  id: string;
  email: string;
  displayName: string;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const user = await requireUser();
  const supabase = await createClient();

  const { data } = await supabase
    .from("profiles")
    .select("id, display_name")
    .eq("id", user.id)
    .maybeSingle<Pick<ProfileRow, "id" | "display_name">>();

  return {
    id: user.id,
    email: user.email ?? "",
    displayName: data?.display_name || (user.email?.split("@")[0] ?? "Driveway Detail"),
  };
});
