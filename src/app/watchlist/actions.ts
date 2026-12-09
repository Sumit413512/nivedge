"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { isVerifiedCustomer } from "@/modules/identity/customer-auth";
import {
  areExtendedCustomerAccountFeaturesEnabled,
  isCustomerAuthIdentityAllowedForRuntime,
  requireCustomerAuthAction
} from "@/modules/identity/customer-auth-server";
import {
  decodeBrowserMarketMonitoringState,
  readPriceAlertTarget,
  readWatchInstrumentKey,
  type BrowserMarketMonitoringState,
  type PriceAlertDirection,
} from "@/modules/watchlists/browser-market-monitoring";
import { readAccountMarketMonitoringState } from "@/modules/watchlists/account-market-monitoring-server";
import type { AccountMarketMonitoringResult } from "@/modules/watchlists/account-market-monitoring";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type AlertInsert =
  Database["public"]["Tables"]["market_price_alerts"]["Insert"];

async function insertAlertWithFreeSlot(
  client: SupabaseClient<Database>,
  alert: Omit<AlertInsert, "slot">,
  usedSlots: Set<number>,
): Promise<"inserted" | "duplicate" | "full" | "error"> {
  for (let slot = 1; slot <= 100; slot += 1) {
    if (usedSlots.has(slot)) continue;
    const { error } = await client
      .from("market_price_alerts")
      .insert({ ...alert, slot });
    if (!error) {
      usedSlots.add(slot);
      return "inserted";
    }
    if (error.code !== "23505") return "error";

    const { data, error: duplicateReadError } = await client
      .from("market_price_alerts")
      .select("alert_id")
      .eq("alert_id", alert.alert_id)
      .maybeSingle();
    if (duplicateReadError) return "error";
    if (data) return "duplicate";

    // Another request claimed this slot after the initial read. Try the next slot.
    usedSlots.add(slot);
  }
  return "full";
}

async function verifiedCustomerClient(): Promise<SupabaseClient<Database>> {
  const config = await requireCustomerAuthAction();
  if (!areExtendedCustomerAccountFeaturesEnabled(config)) notFound();
  const client = await createSupabaseServerClient({ httpOnly: true });
  const { data, error } = await client.auth.getUser();
  if (error || !isVerifiedCustomer(data.user) ||
      !isCustomerAuthIdentityAllowedForRuntime(data.user?.email, config)) {
    redirect("/sign-in");
  }
  return client;
}

async function result(
  client: SupabaseClient<Database>,
): Promise<AccountMarketMonitoringResult> {
  const state = await readAccountMarketMonitoringState(client);
  return state
    ? { ok: true, state }
    : {
        ok: false,
        message:
          "Account monitoring is temporarily unavailable. No browser data was removed.",
      };
}

export async function setAccountWatchInstrument(
  rawKey: unknown,
  watched: boolean,
): Promise<AccountMarketMonitoringResult> {
  const key = readWatchInstrumentKey(rawKey);
  if (!key || typeof watched !== "boolean") {
    return { ok: false, message: "That watchlist change is invalid." };
  }

  const client = await verifiedCustomerClient();
  const mutation = watched
    ? await client
        .from("market_watchlist_items")
        .insert({ instrument_key: key })
    : await client
        .from("market_watchlist_items")
        .delete()
        .eq("instrument_key", key);

  if (mutation.error && mutation.error.code !== "23505") {
    return {
      ok: false,
      message: "The watchlist change could not be synced. Try again.",
    };
  }
  return result(client);
}

export async function createAccountPriceAlert(input: {
  id: string;
  instrumentKey: string;
  direction: PriceAlertDirection;
  target: number;
  createdAt: string;
}): Promise<AccountMarketMonitoringResult> {
  const instrumentKey = readWatchInstrumentKey(input?.instrumentKey);
  const target = readPriceAlertTarget(input?.target);
  const createdAt = Date.parse(input?.createdAt ?? "");
  if (
    !uuidPattern.test(input?.id ?? "") ||
    !instrumentKey ||
    (input?.direction !== "above" && input?.direction !== "below") ||
    target === null ||
    !Number.isFinite(createdAt)
  ) {
    return { ok: false, message: "That price alert is invalid." };
  }

  const client = await verifiedCustomerClient();
  const { data: slots, error: slotError } = await client
    .from("market_price_alerts")
    .select("slot,alert_id");
  if (slotError) return result(client);
  if (slots.some((row) => row.alert_id === input.id)) return result(client);

  const used = new Set(slots.map((row) => row.slot));
  const inserted = await insertAlertWithFreeSlot(
    client,
    {
      alert_id: input.id,
      instrument_key: instrumentKey,
      direction: input.direction,
      target,
      enabled: true,
    },
    used,
  );
  if (inserted === "full")
    return { ok: false, message: "This account already has 100 price alerts." };
  if (inserted === "error")
    return {
      ok: false,
      message: "The price alert could not be synced. Try again.",
    };
  const watchMutation = await client
    .from("market_watchlist_items")
    .insert({ instrument_key: instrumentKey });
  if (watchMutation.error && watchMutation.error.code !== "23505")
    return result(client);
  return result(client);
}

export async function setAccountPriceAlertEnabled(
  alertId: string,
  enabled: boolean,
): Promise<AccountMarketMonitoringResult> {
  if (!uuidPattern.test(alertId) || typeof enabled !== "boolean") {
    return { ok: false, message: "That price alert change is invalid." };
  }
  const client = await verifiedCustomerClient();
  const { error } = await client
    .from("market_price_alerts")
    .update({ enabled })
    .eq("alert_id", alertId);
  if (error)
    return {
      ok: false,
      message: "The price alert could not be updated. Try again.",
    };
  return result(client);
}

export async function deleteAccountPriceAlert(
  alertId: string,
): Promise<AccountMarketMonitoringResult> {
  if (!uuidPattern.test(alertId)) {
    return { ok: false, message: "That price alert is invalid." };
  }
  const client = await verifiedCustomerClient();
  const { error } = await client
    .from("market_price_alerts")
    .delete()
    .eq("alert_id", alertId);
  if (error)
    return {
      ok: false,
      message: "The price alert could not be deleted. Try again.",
    };
  return result(client);
}

export async function mergeBrowserMonitoringIntoAccount(
  rawState: BrowserMarketMonitoringState,
): Promise<AccountMarketMonitoringResult> {
  const incoming = decodeBrowserMarketMonitoringState(rawState);
  const client = await verifiedCustomerClient();
  const current = await readAccountMarketMonitoringState(client);
  if (!current) return result(client);

  const existingKeys = new Set(current.instruments);
  for (const instrumentKey of incoming.instruments) {
    if (existingKeys.has(instrumentKey)) continue;
    const { error } = await client
      .from("market_watchlist_items")
      .insert({ instrument_key: instrumentKey });
    if (error && error.code !== "23505") return result(client);
    existingKeys.add(instrumentKey);
  }

  const { data: rows, error: readError } = await client
    .from("market_price_alerts")
    .select("slot,alert_id");
  if (readError) return result(client);
  const existingIds = new Set(rows.map((row) => row.alert_id));
  const usedSlots = new Set(rows.map((row) => row.slot));

  for (const alert of incoming.alerts) {
    if (!uuidPattern.test(alert.id) || existingIds.has(alert.id)) continue;
    const inserted = await insertAlertWithFreeSlot(
      client,
      {
        alert_id: alert.id,
        instrument_key: alert.instrumentKey,
        direction: alert.direction,
        target: alert.target,
        enabled: alert.enabled,
      },
      usedSlots,
    );
    if (inserted === "full") break;
    if (inserted === "error") return result(client);
    existingIds.add(alert.id);
  }

  return result(client);
}
