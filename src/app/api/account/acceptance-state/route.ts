import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isVerifiedCustomer } from "@/modules/identity/customer-auth";
import {
  getCustomerAuthConfig,
  isCustomerAuthIdentityAllowedForRuntime
} from "@/modules/identity/customer-auth-server";
import { isConfiguredNivedgeAdminEmail } from "@/modules/identity/admin-access-server";

export const dynamic = "force-dynamic";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Vary": "Cookie",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow"
} as const;

const schema = "nivedge-protected-auth-acceptance/v1";

export async function GET() {
  const config = await getCustomerAuthConfig();
  if (!config || config.accessMode !== "protected-acceptance") {
    return NextResponse.json(
      { available: false },
      { status: 404, headers: privateHeaders }
    );
  }

  const client = await createSupabaseServerClient({ httpOnly: true });
  const { data, error } = await client.auth.getUser();
  const acceptedIdentity =
    !error &&
    isVerifiedCustomer(data.user) &&
    isCustomerAuthIdentityAllowedForRuntime(data.user?.email, config);

  return NextResponse.json(
    {
      schema,
      acceptanceMode: true,
      authenticated: acceptedIdentity,
      admin: acceptedIdentity && isConfiguredNivedgeAdminEmail(data.user?.email),
      registrationEnabled: config.registrationEnabled,
      publicAuthEnabled: process.env.NIVEDGE_CUSTOMER_AUTH_ENABLED === "true"
    },
    { headers: privateHeaders }
  );
}
