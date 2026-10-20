import type { NextRequest } from "next/server";
import { updateSupabaseSession } from "@/lib/supabase/proxy";
import { NextResponse } from "next/server";
import { isDevelopmentAuthEnabled } from "@/modules/identity/development-auth-server";

export async function proxy(request: NextRequest) {
  if ((request.nextUrl.pathname.startsWith("/development") || request.nextUrl.pathname.startsWith("/api/development")) && !isDevelopmentAuthEnabled()) return NextResponse.next({ request });
  return updateSupabaseSession(request);
}

export const config = {
  matcher: [
    "/development/:path*",
    "/api/development/:path*",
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
