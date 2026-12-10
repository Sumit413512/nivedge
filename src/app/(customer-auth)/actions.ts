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
import {
  isCustomerAuthIdentityAllowedForRuntime,
  requireCustomerAuthAction,
} from "@/modules/identity/customer-auth-server";
import {
  customerMfaSignInHref,
  customerSessionNeedsMfa,
  parseCustomerAssuranceLevel,
  parseCustomerMfaFactorId,
  parseCustomerTotpCode,
  type CustomerMfaSignInState,
} from "@/modules/identity/customer-mfa-sign-in";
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

  const [assurance, factors] = await Promise.all([
    client.auth.mfa.getAuthenticatorAssuranceLevel(),
    client.auth.mfa.listFactors(),
  ]);
  if (assurance.error || factors.error) {
    await client.auth.signOut({ scope: "local" });
    return {
      step: "code",
      email,
      error: "Your account security status could not be checked. Request a new code and try again.",
    };
  }

  const next = parseCustomerReturnPath(form.get("next"));
  const verifiedFactorCount = factors.data.totp.filter(
    (factor) => factor.status === "verified"
  ).length;
  if (customerSessionNeedsMfa({
    currentLevel: parseCustomerAssuranceLevel(assurance.data.currentLevel),
    nextLevel: parseCustomerAssuranceLevel(assurance.data.nextLevel),
    verifiedFactorCount,
  })) {
    redirect(customerMfaSignInHref(next));
  }
  redirect(next);
}

export async function completeCustomerMfaSignIn(
  _previous: CustomerMfaSignInState,
  form: FormData
): Promise<CustomerMfaSignInState> {
  const config = await requireCustomerAuthAction();
  const next = parseCustomerReturnPath(form.get("next"));
  const factorId = parseCustomerMfaFactorId(form.get("factorId"));
  const code = parseCustomerTotpCode(form.get("code"));
  if (!factorId || !code) {
    return { error: "Enter the current six-digit code from your authenticator app." };
  }

  const client = await createSupabaseServerClient({ httpOnly: true });
  const { data: identity, error: identityError } = await client.auth.getUser();
  if (identityError || !isVerifiedCustomer(identity.user) ||
      !isCustomerAuthIdentityAllowedForRuntime(identity.user?.email, config)) {
    redirect(customerAuthSignInHref(next));
  }

  const factors = await client.auth.mfa.listFactors();
  if (factors.error || !factors.data.totp.some(
    (factor) => factor.id === factorId && factor.status === "verified"
  )) {
    return { error: "That authenticator is not available for this account. Refresh and try again." };
  }

  const challenge = await client.auth.mfa.challenge({ factorId });
  if (challenge.error) {
    return { error: "The authenticator challenge could not be started. Try again." };
  }
  const verified = await client.auth.mfa.verify({
    factorId,
    challengeId: challenge.data.id,
    code,
  });
  if (verified.error) {
    return { error: "That authenticator code could not be verified. Check the code and try again." };
  }

  const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || parseCustomerAssuranceLevel(assurance.data.currentLevel) !== "aal2") {
    return { error: "The stronger session could not be confirmed. Refresh and try again." };
  }
  redirect(next);
}

function customerAuthSignInHref(returnTo: string): string {
  return returnTo === "/dashboard"
    ? "/sign-in"
    : `/sign-in?next=${encodeURIComponent(returnTo)}`;
}

export async function signOutCustomer() {
  await requireCustomerAuthAction();
  const client = await createSupabaseServerClient({ httpOnly: true });
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) redirect("/account?error=signout");
  redirect("/sign-in");
}
