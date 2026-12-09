import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isVerifiedCustomer } from "@/modules/identity/customer-auth";
import {
  getCustomerAuthConfig,
  isCustomerAuthIdentityAllowedForRuntime
} from "@/modules/identity/customer-auth-server";

export const dynamic = "force-dynamic";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Vary": "Cookie",
  "X-Content-Type-Options": "nosniff"
} as const;

export async function GET() {
  const config = await getCustomerAuthConfig();
  if (!config) {
    return NextResponse.json(
      { available: false, authenticated: false },
      { headers: privateHeaders }
    );
  }

  const client = await createSupabaseServerClient({ httpOnly: true });
  const { data, error } = await client.auth.getUser();

  const authenticated = !error && isVerifiedCustomer(data.user) &&
    isCustomerAuthIdentityAllowedForRuntime(data.user?.email, config);

  return NextResponse.json(
    {
      available: true,
      authenticated
    },
    { headers: privateHeaders }
  );
}
