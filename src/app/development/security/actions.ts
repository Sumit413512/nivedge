"use server";

import { createClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSupabasePublicConfig } from "@/lib/config/env";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { isDevelopmentMutationOrigin } from "@/modules/identity/development-auth";

const securityPath = "/development/security";

export async function changeDevelopmentPassword(form: FormData) {
  const { client, user } = await getApprovedDevelopmentAccount();
  const request = await headers();
  if (!isDevelopmentMutationOrigin(request.get("origin"), request.get("host"), process.env.NODE_ENV)) {
    redirect(securityPath + "?password=failed");
  }

  const current = form.get("currentPassword");
  const next = form.get("newPassword");
  const confirm = form.get("confirmPassword");
  if (typeof current !== "string" || !current || current.length > 1024 ||
      typeof next !== "string" || Array.from(next).length < 12 || new TextEncoder().encode(next).length > 72 ||
      confirm !== next || current === next) {
    redirect(securityPath + "?password=invalid");
  }

  if (!user.email) redirect(securityPath + "?password=failed");
  if (user.factors?.some((factor) => factor.status === "verified")) {
    const { data, error } = await client.auth.getClaims();
    if (error || data?.claims.sub !== user.id || data.claims.aal !== "aal2") {
      redirect(securityPath + "?password=verify");
    }
  }

  // Verify the password without replacing the page's existing session or its MFA assurance.
  const { url, publishableKey } = getSupabasePublicConfig();
  const verifier = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const proof = await verifier.auth.signInWithPassword({ email: user.email, password: current });
  if (proof.error || !proof.data.session) redirect(securityPath + "?password=failed");
  const { error: revokeError } = await verifier.auth.signOut({ scope: "local" });
  if (revokeError || proof.data.user?.id !== user.id) redirect(securityPath + "?password=failed");

  const { error } = await client.auth.updateUser({ password: next, current_password: current });
  redirect(securityPath + (error ? "?password=failed" : "?password=changed"));
}
