import type { NextRequest } from "next/server";
import { updateSupabaseSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSupabaseSession(request);
}

export const config = {
  matcher: [
    "/app/:path*",
    "/account/:path*",
    "/settings/:path*",
    "/broker/:path*",
    "/paper/:path*",
    "/execution/:path*",
    "/expert/:path*",
    "/admin/:path*"
  ]
};
