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

function parseHttpUrl(value: string, name: string, httpsOnly = false): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid absolute URL.`);
  }

  const allowedProtocol = httpsOnly ? parsed.protocol === "https:" : parsed.protocol === "https:" || parsed.protocol === "http:";
  if (!allowedProtocol) {
    throw new Error(`${name} must use ${httpsOnly ? "https" : "http or https"}.`);
  }

  return parsed.toString().replace(/\/$/, "");
}

export function getPublicEnv(): PublicEnv {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  return {
    appEnv: process.env.NEXT_PUBLIC_APP_ENV ?? "development",
    siteUrl: parseHttpUrl(siteUrl, "NEXT_PUBLIC_SITE_URL"),
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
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
    url: parseHttpUrl(url, "NEXT_PUBLIC_SUPABASE_URL", true),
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
