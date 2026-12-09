export type EmailCodeIntent = "register" | "sign-in";

export type EmailCodeState =
  | { step: "email"; error?: string }
  | { step: "code"; email: string; error?: string };

export function parseAccountEmail(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function parseEmailCode(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim();
  return /^[0-9]{6}$/.test(code) ? code : null;
}

export function isVerifiedCustomer(user: {
  email?: string;
  email_confirmed_at?: string;
  is_anonymous?: boolean;
  role?: string;
} | null | undefined): boolean {
  return user?.role === "authenticated" && user.is_anonymous !== true &&
    Boolean(user.email && user.email_confirmed_at);
}

export function parseCustomerAuthAcceptanceEmails(value: string | undefined): readonly string[] {
  if (!value) return [];
  const emails = value
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
  return [...new Set(emails)].slice(0, 10);
}

export function isCustomerAuthAcceptanceEmail(
  email: string | null | undefined,
  configuredAllowlist: string | undefined
): boolean {
  if (!email) return false;
  return parseCustomerAuthAcceptanceEmails(configuredAllowlist).includes(email.trim().toLowerCase());
}

export function getCustomerAuthSettings(
  config: { appEnv: string; siteUrl: string; supabaseUrl?: string; supabasePublishableKey?: string },
  enabled: string | undefined,
  turnstileSiteKey: string | undefined,
  host: string | null
) {
  const origin = new URL(config.siteUrl);
  const providerHost = config.supabaseUrl && new URL(config.supabaseUrl).hostname;
  if (enabled !== "true" || config.appEnv !== "nivedge-production" ||
    origin.protocol !== "https:" || origin.port || !origin.hostname.includes(".") ||
    origin.host !== host || !providerHost || !/^[a-z0-9]{20}\.supabase\.co$/.test(providerHost) ||
    providerHost === "pnnnujpxugsuiqmcatcz.supabase.co" ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.supabasePublishableKey ?? "") ||
    !turnstileSiteKey || !/^[A-Za-z0-9_-]{10,100}$/.test(turnstileSiteKey) ||
    /^[123]x0{20}(AA|AB|BB|FF)$/.test(turnstileSiteKey)) {
    return null;
  }
  return { origin: origin.origin, turnstileSiteKey };
}

type ProductionAuthDesignation = {
  schema: string;
  production_auth_approved: boolean;
  provider_otp_captcha_verified: boolean;
  production_supabase_designated: boolean;
  production_supabase_state: string;
  production_supabase_project_ref: string | null;
  forbidden_project_refs: readonly string[];
};

function matchesExactDesignatedProject(
  providerUrl: string | undefined,
  readiness: ProductionAuthDesignation
): boolean {
  const ref = readiness.production_supabase_project_ref;
  return readiness.schema === "nivedge-production-auth-readiness/v3" &&
    readiness.production_supabase_designated === true &&
    typeof ref === "string" && /^[a-z0-9]{20}$/.test(ref) &&
    !readiness.forbidden_project_refs.includes(ref) &&
    (providerUrl === `https://${ref}.supabase.co` ||
      providerUrl === `https://${ref}.supabase.co/`);
}

export function matchesAcceptedProductionAuthProject(
  providerUrl: string | undefined,
  readiness: ProductionAuthDesignation
): boolean {
  return matchesExactDesignatedProject(providerUrl, readiness) &&
    readiness.production_auth_approved === true &&
    readiness.provider_otp_captcha_verified === true &&
    readiness.production_supabase_state === "accepted_bound";
}

export function matchesDesignatedProductionAuthProjectForAcceptance(
  providerUrl: string | undefined,
  readiness: ProductionAuthDesignation
): boolean {
  return matchesExactDesignatedProject(providerUrl, readiness) &&
    readiness.production_auth_approved === false &&
    readiness.production_supabase_state === "designated_unbound";
}
