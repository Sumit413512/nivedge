export type PublicEnv = {
  appEnv: string;
  siteUrl: string;
  supabaseUrl?: string;
  supabasePublishableKey?: string;
};

export function getPublicEnv(): PublicEnv {
  return {
    appEnv: process.env.NEXT_PUBLIC_APP_ENV ?? "development",
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  };
}

export function hasSupabasePublicConfig(): boolean {
  const env = getPublicEnv();
  return Boolean(env.supabaseUrl && env.supabasePublishableKey);
}
