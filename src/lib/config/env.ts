export type PublicEnv = {
  appEnv: string;
  siteUrl: string;
  supabaseUrl?: string;
  supabasePublishableKey?: string;
};

export type SupabasePublicConfig = {
  url: string;
  publishableKey: string;
};

const blockedSupabaseProjectRefs = new Set([
  "cnpsvfpcxbrygynihlxs"
]);

const productRehearsalSupabase = "http://127.0.0.1:55431";
const customerRehearsalTurnstile = "1x00000000000000000000AA";

function exactLoopbackRehearsalOrigin(value: string | undefined): URL | null {
  if (!value) return null;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  const port = Number(parsed.port);
  if (
    parsed.protocol !== "http:" ||
    parsed.hostname !== "127.0.0.1" ||
    !Number.isSafeInteger(port) ||
    port < 1024 ||
    port > 65535 ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== "/" ||
    parsed.search ||
    parsed.hash
  ) {
    return null;
  }
  return parsed;
}

export function getLoopbackCustomerAuthRehearsal(host?: string | null) {
  const origin = exactLoopbackRehearsalOrigin(process.env.NEXT_PUBLIC_SITE_URL);
  const supabase = exactLoopbackRehearsalOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.NEXT_PUBLIC_APP_ENV !== "nivedge-auth-rehearsal" ||
    process.env.NIVEDGE_CUSTOMER_AUTH_ENABLED !== "true" ||
    process.env.NIVEDGE_TURNSTILE_SITE_KEY !== customerRehearsalTurnstile ||
    !origin ||
    !supabase ||
    origin.port === supabase.port ||
    (host !== undefined && host !== origin.host)
  ) {
    return null;
  }
  return { origin: origin.origin, turnstileSiteKey: customerRehearsalTurnstile };
}

function parseHttpUrl(value: string, name: string, httpsOnly = false): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid absolute URL.`);
  }

  const allowedProtocol = httpsOnly
    ? parsed.protocol === "https:"
    : parsed.protocol === "https:" || parsed.protocol === "http:";

  if (!allowedProtocol) {
    throw new Error(`${name} must use ${httpsOnly ? "https" : "http or https"}.`);
  }

  return parsed.toString().replace(/\/$/, "");
}

function isLocalDevelopmentHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase();

  return (
    normalized === "localhost" ||
    normalized.endsWith(".localhost") ||
    normalized === "[::1]" ||
    /^127(?:\.\d{1,3}){3}$/.test(normalized)
  );
}

function assertSiteOrigin(value: string): string {
  const parsed = new URL(parseHttpUrl(value, "NEXT_PUBLIC_SITE_URL"));

  if (parsed.username || parsed.password) {
    throw new Error("NEXT_PUBLIC_SITE_URL must not contain embedded credentials.");
  }

  if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error(
      "NEXT_PUBLIC_SITE_URL must be an origin-only URL with no path, query string or fragment."
    );
  }

  const localHttp =
    parsed.protocol === "http:" && isLocalDevelopmentHostname(parsed.hostname);

  if (parsed.protocol !== "https:" && !localHttp) {
    throw new Error(
      "NEXT_PUBLIC_SITE_URL must use https outside localhost/loopback development."
    );
  }

  return parsed.origin;
}

function assertDedicatedNivedgeSupabaseUrl(value: string): string {
  const customerRehearsal = getLoopbackCustomerAuthRehearsal();
  if (
    customerRehearsal &&
    value === process.env.NEXT_PUBLIC_SUPABASE_URL
  ) {
    return new URL(value).origin;
  }
  if (value === productRehearsalSupabase && (
    process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_APP_ENV === "nivedge-product-rehearsal" &&
    process.env.NEXT_PUBLIC_SITE_URL === "http://127.0.0.1:3100" &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === productRehearsalSupabase
  )) return value;
  const url = parseHttpUrl(value, "NEXT_PUBLIC_SUPABASE_URL", true);
  const parsed = new URL(url);

  if (parsed.username || parsed.password) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must not contain embedded credentials.");
  }

  if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL must be an origin-only URL with no path, query string or fragment."
    );
  }

  const hostname = parsed.hostname.toLowerCase();

  for (const projectRef of blockedSupabaseProjectRefs) {
    if (hostname === `${projectRef}.supabase.co`) {
      throw new Error(
        `NEXT_PUBLIC_SUPABASE_URL points to blocked Supabase project ${projectRef}. This project contains PlaceAI data and must never be used by Nivedge. Configure a dedicated Nivedge Supabase project.`
      );
    }
  }

  return parsed.origin;
}

export function getPublicEnv(): PublicEnv {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  return {
    appEnv: process.env.NEXT_PUBLIC_APP_ENV ?? "development",
    siteUrl: assertSiteOrigin(siteUrl),
    supabaseUrl: supabaseUrl ? assertDedicatedNivedgeSupabaseUrl(supabaseUrl) : undefined,
    supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  };
}

export function getSupabasePublicConfig(): SupabasePublicConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error("Supabase public configuration is not set.");
  }

  if (!publishableKey.startsWith("sb_publishable_")) {
    throw new Error("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must use a modern Supabase publishable key.");
  }

  return {
    url: assertDedicatedNivedgeSupabaseUrl(url),
    publishableKey
  };
}

export function hasSupabasePublicConfig(): boolean {
  try {
    getSupabasePublicConfig();
    return true;
  } catch {
    return false;
  }
}
