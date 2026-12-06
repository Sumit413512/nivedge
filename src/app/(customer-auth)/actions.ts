"use server";

import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { getSupabasePublicConfig } from "@/lib/config/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  isVerifiedCustomer, parseAccountEmail, parseEmailCode,
  type EmailCodeIntent, type EmailCodeState,
} from "@/modules/identity/customer-auth";
import { parseCustomerReturnPath } from "@/modules/identity/customer-auth-return";
import { requireCustomerAuthAction } from "@/modules/identity/customer-auth-server";
import { verifyCustomerTurnstile } from "@/modules/identity/turnstile-server";

function isAuthRehearsal(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_APP_ENV === "nivedge-auth-rehearsal"
  );
}

export async function sendEmailCode(
  intent: EmailCodeIntent, _previous: EmailCodeState, form: FormData
): Promise<EmailCodeState> {
  const config = await requireCustomerAuthAction();
  if (intent !== "register" && intent !== "sign-in") {
    return { step: "email", error: "Open the registration or sign-in page and try again." };
  }

  const email = parseAccountEmail(form.get("email"));
  if (!email) return { step: "email", error: "Enter a valid email address." };

  const captchaToken = form.get("cf-turnstile-response");
  if (typeof captchaToken !== "string" || !captchaToken || captchaToken.length > 2048) {
    return { step: "email", error: "Complete the security check and try again." };
  }

  const challengeValid = await verifyCustomerTurnstile({
    token: captchaToken,
    expectedHostname: new URL(config.origin).hostname
  });
  if (!challengeValid) {
    return { step: "email", error: "The security check expired or failed. Try it again." };
  }

  const { url, publishableKey } = getSupabasePublicConfig();
  const client = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const rehearsal = isAuthRehearsal();
  const { error } = await client.auth.signInWithOtp({
    email,
    options: rehearsal
      ? { shouldCreateUser: intent === "register", captchaToken }
      : { shouldCreateUser: intent === "register" },
  });

  if (error?.status === 429) {
    return {
      step: "email",
      error: "Too many code requests. Wait a moment before trying again."
    };
  }
  if (rehearsal && error?.code === "captcha_failed") {
    return { step: "email", error: "The security check expired or failed. Try it again." };
  }

  // Existing and unknown addresses receive the same post-send state so sign-in
  // does not reveal whether an account exists.
  return { step: "code", email };
}

export async function verifyEmailCode(_previous: EmailCodeState, form: FormData): Promise<EmailCodeState> {
  await requireCustomerAuthAction();
  const email = parseAccountEmail(form.get("email"));
  if (!email) return { step: "email", error: "Enter a valid email address." };

  const token = parseEmailCode(form.get("code"));
  if (!token) return { step: "code", email, error: "Enter the six-digit code from your email." };

  const client = await createSupabaseServerClient({ httpOnly: true });
  const { data, error } = await client.auth.verifyOtp({ email, token, type: "email" });
  if (error || !data.session || !isVerifiedCustomer(data.user)) {
    if (data.session) await client.auth.signOut({ scope: "local" });
    return { step: "code", email, error: "That code could not be verified. Check it or request a new one." };
  }
  redirect(parseCustomerReturnPath(form.get("next")));
}

export async function signOutCustomer() {
  await requireCustomerAuthAction();
  const client = await createSupabaseServerClient({ httpOnly: true });
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) redirect("/account?error=signout");
  redirect("/sign-in");
}
