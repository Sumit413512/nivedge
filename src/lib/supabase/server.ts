import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabasePublicConfig } from "@/lib/config/env";
import type { Database } from "./database.types";

export async function createSupabaseServerClient({ httpOnly }: { httpOnly?: boolean } = {}) {
  const { url, publishableKey } = getSupabasePublicConfig();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, publishableKey, {
    cookieOptions: { secure: process.env.NODE_ENV === "production", sameSite: "lax", httpOnly },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet, _headers) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components cannot write cookies. Once auth is approved,
          // proxy.ts will own session refresh and response cache headers.
        }
      }
    }
  });
}
