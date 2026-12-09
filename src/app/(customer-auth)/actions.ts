"use server";

import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { getSupabasePublicConfig } from "@/lib/config/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  isCustomerAuthAcceptanceEmail, isVerifiedCustomer, parseAccountEmail, parseEmailCode,
  type EmailCodeIntent, type EmailCodeState,
} from "@/modules/identity/customer-auth";
import { parseCustomerReturnPath } from "@/modules/identity/customer-auth-return";
import { requireCustomerAuthAction } from "@/modules/identity/customer-auth-server";
import { verifyCustomerTurnstile } from "@/modules/identity/turnstile-server";
import { resolveCustomerOtpCaptcha } from "@/modules/identity/turnstile-contract";

export async function sendEmailCode(
  intent: EmailCodeIntent, previous: EmailCodeState, form: FormData
): Promise<EmailCodeState> {
  const config = await requireCustomerAuthAction();
  const previousEmail = previous?.step === "code" ? parseAccountEmail(previous.email) : null;
  const rejectSend = (error: string): EmailCodeState => previousEmail
    ? { step: "code", email: previousEmail, error }
    : { step: "email", error };
  if (intent !== "register" && intent !== "sign-in") {
    return rejectSend("Open the registration or sign-in page and try again.");
  }

  const email = parseAccountEmail(form.get("email"));
  if (!email) return rejectSend("Enter a valid email address.");
  if (config.accessMode === "protected-acceptance") {
    if (intent !== "sign-in" ||
        !isCustomerAuthAcceptanceEmail(email, process.env.NIVEDGE_AUTH_ACCEPTANCE_EMAILS)) {
      return rejectSend("This protected acceptance session is limited to approved existing test accounts.");
    }
  }

  const captchaToken = await resolveCustomerOtpCaptcha(form, config.challenges.mode, (token) =>
    verifyCustomerTurnstile({ token, expectedHostname: new URL(config.origin).hostname })
  );
  if (!captchaToken) {
    return rejectSend("The security check expired or failed. Try it again.");
  }

  const { url, publishableKey } = getSupabasePublicConfig();
  const client = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { error } = await client.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: intent === "register", captchaToken },
  });

  if (error?.status === 429) {
    return rejectSend("Too many code requests. Wait a moment before trying again.");
  }
  if (error?.code === "captcha_failed") {
    return rejectSend("The security check expired or failed. Try it again.");
  }
  if (error && config.accessMode === "protected-acceptance") {
    return rejectSend("The protected sign-in request was rejected by the identity provider.");
  }

  // Existing and unknown addresses receive the same post-send state so sign-in
  // does not reveal whether an account exists.
  return { step: "code", email };
}

export async function verifyEmailCode(_previous: EmailCodeState, form: FormData): Promise<EmailCodeState> {
  const config = await requireCustomerAuthAction();
  const email = parseAccountEmail(form.get("email"));
  if (!email) return { step: "email", error: "Enter a valid email address." };
  if (config.accessMode === "protected-acceptance" &&
      !isCustomerAuthAcceptanceEmail(email, process.env.NIVEDGE_AUTH_ACCEPTANCE_EMAILS)) {
    return { step: "code", email, error: "This protected acceptance session is limited to approved existing test accounts." };
  }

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
