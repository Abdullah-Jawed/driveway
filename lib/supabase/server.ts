import "server-only";

import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

import type { Database } from "@/types/database";
import { supabaseAnonKey, supabaseUrl } from "./env";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Reads the session from cookies; token refresh happens in proxy.ts, so a
 * failed cookie write inside a Server Component is safe to ignore.
 */
export async function createClient() {
  // Supabase checks token expiry against the clock, which Cache Components
  // treats as request-time IO. Declaring it here keeps every query out of the
  // static shell instead of failing the prerender.
  await io();
  const cookieStore = await cookies();

  return createServerClient<Database>(supabaseUrl(), supabaseAnonKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component: proxy.ts refreshes the session.
        }
      },
    },
  });
}
