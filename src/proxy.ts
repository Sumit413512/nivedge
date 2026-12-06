import type { NextRequest } from "next/server";
import { updateSupabaseSession } from "@/lib/supabase/proxy";
import { hasSupabasePublicConfig } from "@/lib/config/env";
import { NextResponse } from "next/server";
import { isDevelopmentAuthEnabled } from "@/modules/identity/development-auth-server";
import { getCustomerAuthConfigForHost } from "@/modules/identity/customer-auth-server";
import {
  maintenanceRetryAfterSeconds,
  readMaintenanceModeEnvironment,
  shouldBlockMutationForMaintenance
} from "@/modules/operations/maintenance";

export async function proxy(request: NextRequest) {
  if (
    shouldBlockMutationForMaintenance(
      request.method,
      readMaintenanceModeEnvironment()
    )
  ) {
    return NextResponse.json(
      { error: "maintenance_mode" },
      {
        status: 503,
        headers: {
          "Cache-Control": "private, no-store",
          "Retry-After": String(maintenanceRetryAfterSeconds),
          "Vary": "Cookie",
          "X-Content-Type-Options": "nosniff"
        }
      }
    );
  }

  if (request.nextUrl.pathname === "/account" || request.nextUrl.pathname.startsWith("/account/")) {
    return getCustomerAuthConfigForHost(request.headers.get("host"))
      ? updateSupabaseSession(request, true)
      : NextResponse.next({ request });
  }
  if ((request.nextUrl.pathname.startsWith("/development") || request.nextUrl.pathname.startsWith("/api/development")) && !isDevelopmentAuthEnabled()) {
    return NextResponse.next({ request });
  }

  // Session refresh is not an authorization decision. When an environment has
  // no approved Supabase binding, handlers keep their own fail-closed states
  // instead of turning an optional refresh into a site-wide runtime error.
  if (!hasSupabasePublicConfig()) return NextResponse.next({ request });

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
