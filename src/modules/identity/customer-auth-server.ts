import "server-only";

import { headers } from "next/headers";
import productionAuthReadiness from "../../../config/production-auth-readiness.json";
import { notFound } from "next/navigation";
import { getLoopbackCustomerAuthRehearsal, getPublicEnv } from "@/lib/config/env";
import {
  getCustomerAuthSettings,
  isCustomerAuthAcceptanceEmail,
  matchesAcceptedProductionAuthProject,
  matchesDesignatedProductionAuthProjectForAcceptance,
  parseCustomerAuthAcceptanceEmails,
} from "./customer-auth";
import { isProductionTurnstileConfigured } from "./turnstile-server";
import { isDistinctProductionProviderSiteKey, type CustomerAuthChallenges } from "./turnstile-contract";

export type CustomerAuthRuntimeMode =
  | "loopback-rehearsal"
  | "protected-acceptance"
  | "production";

export type CustomerAuthRuntimeConfig = {
  origin: string;
  challenges: CustomerAuthChallenges;
  accessMode: CustomerAuthRuntimeMode;
  registrationEnabled: boolean;
};

export function getCustomerAuthConfigForHost(
  host: string | null
): CustomerAuthRuntimeConfig | null {
  try {
    const rehearsal = getLoopbackCustomerAuthRehearsal(host);
    if (rehearsal) {
      const config = getPublicEnv();
      return /^sb_publishable_[A-Za-z0-9_-]+$/.test(config.supabasePublishableKey ?? "")
        ? {
            origin: rehearsal.origin,
            challenges: { mode: "loopback-single", appSiteKey: rehearsal.turnstileSiteKey },
            accessMode: "loopback-rehearsal",
            registrationEnabled: true,
          }
        : null;
    }
    const config = getPublicEnv();
    const normalizedHost = host?.toLowerCase() ?? null;
    const finalProduction = matchesAcceptedProductionAuthProject(
      config.supabaseUrl,
      productionAuthReadiness
    );
    const protectedAcceptance =
      process.env.NIVEDGE_CUSTOMER_AUTH_ACCEPTANCE_ENABLED === "true" &&
      process.env.NIVEDGE_CUSTOMER_AUTH_ENABLED !== "true" &&
      normalizedHost === "nivedge.net" &&
      new URL(config.siteUrl).hostname === "nivedge.net" &&
      parseCustomerAuthAcceptanceEmails(process.env.NIVEDGE_AUTH_ACCEPTANCE_EMAILS).length > 0 &&
      matchesDesignatedProductionAuthProjectForAcceptance(
        config.supabaseUrl,
        productionAuthReadiness
      );

    if (!finalProduction && !protectedAcceptance) return null;

    const settings = getCustomerAuthSettings(
      config,
      finalProduction ? process.env.NIVEDGE_CUSTOMER_AUTH_ENABLED : "true",
      process.env.NIVEDGE_TURNSTILE_SITE_KEY,
      normalizedHost
    );
    const providerSiteKey = process.env.NIVEDGE_OTP_PROVIDER_TURNSTILE_SITE_KEY;
    if (!settings || !isProductionTurnstileConfigured() ||
        !isDistinctProductionProviderSiteKey(providerSiteKey, settings.turnstileSiteKey)) {
      return null;
    }
    return {
      origin: settings.origin,
      challenges: { mode: "dual", appSiteKey: settings.turnstileSiteKey, providerSiteKey },
      accessMode: protectedAcceptance ? "protected-acceptance" : "production",
      registrationEnabled: !protectedAcceptance,
    };
  } catch {
    return null;
  }
}

export async function getCustomerAuthConfig() {
  return getCustomerAuthConfigForHost((await headers()).get("host"));
}

export function isCustomerAuthIdentityAllowedForRuntime(
  email: string | null | undefined,
  config: CustomerAuthRuntimeConfig
): boolean {
  return config.accessMode !== "protected-acceptance" ||
    isCustomerAuthAcceptanceEmail(email, process.env.NIVEDGE_AUTH_ACCEPTANCE_EMAILS);
}

export function areExtendedCustomerAccountFeaturesEnabled(
  config: CustomerAuthRuntimeConfig
): boolean {
  return config.accessMode !== "protected-acceptance";
}

export async function requireCustomerAuthAction() {
  const config = await getCustomerAuthConfig();
  if (!config || (await headers()).get("origin") !== config.origin) notFound();
  return config;
}
