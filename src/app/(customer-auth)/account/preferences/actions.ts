"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isVerifiedCustomer } from "@/modules/identity/customer-auth";
import {
  areExtendedCustomerAccountFeaturesEnabled,
  isCustomerAuthIdentityAllowedForRuntime,
  requireCustomerAuthAction
} from "@/modules/identity/customer-auth-server";
import {
  customerPreferencesMetadataKey,
  parseCustomerPreferenceInput
} from "@/modules/identity/customer-preferences";

function metadataRoot(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? { ...(value as Record<string, unknown>) }
    : {};
}

async function verifiedCustomerClient() {
  const config = await requireCustomerAuthAction();
  if (!areExtendedCustomerAccountFeaturesEnabled(config)) redirect("/account");
  const client = await createSupabaseServerClient({ httpOnly: true });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user || !isVerifiedCustomer(data.user) ||
      !isCustomerAuthIdentityAllowedForRuntime(data.user.email, config)) {
    redirect("/sign-in");
  }
  return { client, user: data.user };
}

export async function saveCustomerPreferences(form: FormData): Promise<never> {
  const { client, user } = await verifiedCustomerClient();
  const parsed = parseCustomerPreferenceInput({
    tradingStyle: form.get("tradingStyle"),
    preferredSegments: form.getAll("preferredSegment"),
    timeZone: form.get("timeZone"),
    defaultQuantity: form.get("defaultQuantity"),
    riskPerTradePercent: form.get("riskPerTradePercent"),
    defaultAlertDirection: form.get("defaultAlertDirection"),
    priceAlertNotificationIntent: form.get("priceAlertNotificationIntent"),
    productUpdateIntent: form.get("productUpdateIntent"),
    theme: form.get("theme")
  });

  if (!parsed.ok) {
    redirect("/account/preferences?error=invalid");
  }

  const metadata = metadataRoot(user.user_metadata);
  metadata[customerPreferencesMetadataKey] = parsed.value;

  const { error } = await client.auth.updateUser({ data: metadata });
  if (error) redirect("/account/preferences?error=save");

  redirect("/account/preferences?saved=1");
}

export async function resetCustomerPreferences(): Promise<never> {
  const { client, user } = await verifiedCustomerClient();
  const metadata = metadataRoot(user.user_metadata);
  metadata[customerPreferencesMetadataKey] = null;

  const { error } = await client.auth.updateUser({ data: metadata });
  if (error) redirect("/account/preferences?error=reset");

  redirect("/account/preferences?reset=1");
}
