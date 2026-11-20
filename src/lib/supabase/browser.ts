"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicConfig, type SupabasePublicConfig } from "@/lib/config/env";
import type { Database } from "./database.types";

export function createSupabaseBrowserClient(
  { url, publishableKey }: SupabasePublicConfig = getSupabasePublicConfig(),
) {
  return createBrowserClient<Database>(url, publishableKey, {
    cookieOptions: { secure: process.env.NODE_ENV === "production", sameSite: "lax" }
  });
}
