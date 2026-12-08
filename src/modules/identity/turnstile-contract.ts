export const customerAuthTurnstileAction = "customer_auth" as const;
export const providerOtpTurnstileAction = "customer_otp_provider" as const;
export const customerAuthResponseField = "cf-turnstile-response" as const;
export const providerOtpResponseField = "nivedge-provider-turnstile-response" as const;

export type CustomerAuthChallenges =
  | { mode: "loopback-single"; appSiteKey: string }
  | { mode: "dual"; appSiteKey: string; providerSiteKey: string };

export function isDistinctProductionProviderSiteKey(
  siteKey: string | undefined,
  appSiteKey: string
): siteKey is string {
  return Boolean(
    siteKey &&
    /^[A-Za-z0-9_-]{10,100}$/.test(siteKey) &&
    !/^[123]x0{20,}(AA|AB|BB|FF)$/.test(siteKey) &&
    siteKey !== appSiteKey
  );
}

function readProof(form: Pick<FormData, "getAll">, name: string): string | null {
  const values = form.getAll(name);
  const token = values[0];
  return values.length === 1 && typeof token === "string" &&
    token.length > 0 && token.length <= 2048 && token.trim() === token ? token : null;
}

// The mode is derived from the server's verified environment, not the form.
export async function resolveCustomerOtpCaptcha(
  form: Pick<FormData, "getAll">,
  mode: CustomerAuthChallenges["mode"],
  verifyAppProof: (token: string) => Promise<boolean>
): Promise<string | null> {
  const appProof = readProof(form, customerAuthResponseField);
  if (!appProof) return null;
  // Loopback's one official dummy proof is only sent to disposable Auth.
  if (mode === "loopback-single") {
    return form.getAll(providerOtpResponseField).length === 0 ? appProof : null;
  }
  if (mode !== "dual") return null;
  const providerProof = readProof(form, providerOtpResponseField);
  if (!providerProof || providerProof === appProof || !await verifyAppProof(appProof)) return null;
  // Native Supabase CAPTCHA consumes only this proof, independently of Siteverify.
  return providerProof;
}
