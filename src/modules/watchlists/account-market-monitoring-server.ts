import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { isVerifiedCustomer } from "@/modules/identity/customer-auth";
import { readCustomerPreferences } from "@/modules/identity/customer-preferences";
import {
  areExtendedCustomerAccountFeaturesEnabled,
  getCustomerAuthConfig,
  isCustomerAuthIdentityAllowedForRuntime
} from "@/modules/identity/customer-auth-server";
import {
  accountMarketMonitoringState,
  type AccountMarketMonitoringContext,
} from "./account-market-monitoring";

export async function readAccountMarketMonitoringState(
  client: SupabaseClient<Database>,
) {
  const [watchlist, alerts] = await Promise.all([
    client
      .from("market_watchlist_items")
      .select("instrument_key")
      .order("created_at", { ascending: true }),
    client
      .from("market_price_alerts")
      .select("alert_id,instrument_key,direction,target,enabled,created_at")
      .order("created_at", { ascending: true }),
  ]);

  if (watchlist.error || alerts.error) return null;
  return accountMarketMonitoringState(watchlist.data, alerts.data);
}

export async function readAccountMarketMonitoringContext(): Promise<AccountMarketMonitoringContext> {
  const config = await getCustomerAuthConfig();
  if (!config || !areExtendedCustomerAccountFeaturesEnabled(config)) {
    return { status: "browser-only" };
  }

  const client = await createSupabaseServerClient({ httpOnly: true });
  const { data, error } = await client.auth.getUser();
  if (error || !isVerifiedCustomer(data.user) ||
      !isCustomerAuthIdentityAllowedForRuntime(data.user?.email, config)) {
    return { status: "signed-out" };
  }

  const notificationIntent = readCustomerPreferences(
    data.user.user_metadata,
  ).priceAlertNotificationIntent;
  const state = await readAccountMarketMonitoringState(client);
  return state
    ? { status: "ready", state, notificationIntent }
    : { status: "unavailable", notificationIntent };
}
