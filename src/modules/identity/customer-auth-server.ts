import "server-only";

import { headers } from "next/headers";
import productionAuthReadiness from "../../../config/production-auth-readiness.json";
import { notFound } from "next/navigation";
import { getLoopbackCustomerAuthRehearsal, getPublicEnv } from "@/lib/config/env";
import { getCustomerAuthSettings, matchesAcceptedProductionAuthProject } from "./customer-auth";
import { isProductionTurnstileConfigured } from "./turnstile-server";
import { isDistinctProductionProviderSiteKey, type CustomerAuthChallenges } from "./turnstile-contract";

export function getCustomerAuthConfigForHost(
  host: string | null
): { origin: string; challenges: CustomerAuthChallenges } | null {
  try {
    const rehearsal = getLoopbackCustomerAuthRehearsal(host);
    if (rehearsal) {
      const config = getPublicEnv();
      return /^sb_publishable_[A-Za-z0-9_-]+$/.test(config.supabasePublishableKey ?? "")
        ? { origin: rehearsal.origin, challenges: { mode: "loopback-single", appSiteKey: rehearsal.turnstileSiteKey } }
        : null;
    }
    const config = getPublicEnv();
    if (!matchesAcceptedProductionAuthProject(config.supabaseUrl, productionAuthReadiness)) return null;
    const settings = getCustomerAuthSettings(
      config,
      process.env.NIVEDGE_CUSTOMER_AUTH_ENABLED,
      process.env.NIVEDGE_TURNSTILE_SITE_KEY,
      host?.toLowerCase() ?? null
    );
    const providerSiteKey = process.env.NIVEDGE_OTP_PROVIDER_TURNSTILE_SITE_KEY;
    if (!settings || !isProductionTurnstileConfigured() ||
        !isDistinctProductionProviderSiteKey(providerSiteKey, settings.turnstileSiteKey)) {
      return null;
    }
    return {
      origin: settings.origin,
      challenges: { mode: "dual", appSiteKey: settings.turnstileSiteKey, providerSiteKey }
    };
  } catch {
    return null;
  }
}

export async function getCustomerAuthConfig() {
  return getCustomerAuthConfigForHost((await headers()).get("host"));
}

export async function requireCustomerAuthAction() {
  const config = await getCustomerAuthConfig();
  if (!config || (await headers()).get("origin") !== config.origin) notFound();
  return config;
}
