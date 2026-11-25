export interface DevelopmentAuthConfig {
  appEnv: string;
  siteUrl: string;
  supabaseUrl?: string;
  supabasePublishableKey?: string;
}

export function isApprovedDevelopmentUser(user: { is_anonymous?: boolean; app_metadata: Record<string, unknown> } | null | undefined): boolean {
  return !!user && user.is_anonymous !== true && user.app_metadata.nivedge_development === true;
}

export function isDevelopmentMutationOrigin(origin: string | null, host: string | null, nodeEnv: string | undefined): boolean {
  if (origin === "https://nivedge.jagtapsumit192005.workers.dev" && host === "nivedge.jagtapsumit192005.workers.dev") return true;
  return nodeEnv === "development" && origin === "http://127.0.0.1:3100" && host === "127.0.0.1:3100";
}

export function isDevelopmentAuthConfig(config: DevelopmentAuthConfig, nodeEnv?: string): boolean {
  // Isolated CI stack only. The hosted development contract below remains exact.
  if (nodeEnv === "development" && config.appEnv === "nivedge-product-rehearsal" &&
    config.siteUrl === "http://127.0.0.1:3100" && config.supabaseUrl === "http://127.0.0.1:55431" &&
    /^sb_publishable_[A-Za-z0-9_-]+$/.test(config.supabasePublishableKey ?? "")) return true;
  return config.appEnv === "nivedge-development" &&
    config.supabaseUrl === "https://pnnnujpxugsuiqmcatcz.supabase.co" &&
    config.siteUrl === "https://nivedge.jagtapsumit192005.workers.dev" &&
    /^sb_publishable_[A-Za-z0-9_-]+$/.test(config.supabasePublishableKey ?? "");
}

export function parseDevelopmentProfile(value: unknown): { display_name: string | null } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).length !== 1 || !Object.hasOwn(record, "display_name")) return null;
  if (record.display_name === null) return { display_name: null };
  if (typeof record.display_name !== "string") return null;
  const name = record.display_name.trim();
  if (!name || Array.from(name).length > 120) return null;
  return { display_name: name };
}
