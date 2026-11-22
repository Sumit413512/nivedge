import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig } from "@/lib/config/env";
import type { Database } from "./database.types";

/**
 * Refreshes Supabase SSR auth cookies for routes that will eventually host
 * authenticated product surfaces. It deliberately does not make an
 * authorization decision; protected handlers must still verify identity and
 * resource capability explicitly.
 */
export async function updateSupabaseSession(request: NextRequest, httpOnly?: boolean) {
  const { url, publishableKey } = getSupabasePublicConfig();
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookieOptions: { secure: process.env.NODE_ENV === "production", sameSite: "lax", httpOnly },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, cacheHeaders) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(cacheHeaders).forEach(([key, value]) => response.headers.set(key, value));
      }
    }
  });

  // Current Supabase SSR guidance requires verified claims rather than trusting
  // getSession() from request cookies. Keep this adjacent to client creation.
  await supabase.auth.getClaims();

  // Authenticated/session-refresh responses must never be shared by a CDN.
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
