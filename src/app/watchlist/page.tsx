import type { Metadata } from "next";
import { WorkspaceToolNav } from "@/components/workspace-tool-nav";
import {
  WatchlistWorkspace,
  type MarketMonitoringSnapshot,
} from "./watchlist-workspace";
import { readOptionsWorkspace } from "@/modules/options/option-chain-read-model";
import { readKrakenCryptoMarket } from "@/modules/market-data/crypto-market";
import { readKrakenPerpetualMarket } from "@/modules/market-data/crypto-perpetual";
import { readWatchInstrumentKey } from "@/modules/watchlists/browser-market-monitoring";
import { readAccountMarketMonitoringContext } from "@/modules/watchlists/account-market-monitoring-server";
import { readPlanningAlertDirection } from "@/modules/planning/preference-query-defaults";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Watchlist & Alerts",
  description:
    "Save a browser-persistent market watchlist and evaluate price-level alerts against current NIVEDGE market snapshots without claiming background monitoring.",
};

export default async function WatchlistPage({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const initialAlertDirection =
    readPlanningAlertDirection(params.direction) ?? "above";
  const [options, spot, perpetual, accountMonitoring] = await Promise.all([
    readOptionsWorkspace(),
    readKrakenCryptoMarket(),
    readKrakenPerpetualMarket(),
    readAccountMarketMonitoringContext(),
  ]);

  const snapshots: MarketMonitoringSnapshot[] = [];

  for (const underlying of options.supportedUnderlyings) {
    const selected = options.snapshot.underlying === underlying;
    snapshots.push({
      key: underlying,
      currentPrice: selected ? options.snapshot.underlyingPrice : null,
      source: selected ? options.snapshot.sourceLabel : null,
      asOf: selected ? options.snapshot.asOf : null,
      status:
        selected && options.snapshot.underlyingPrice !== null
          ? "available"
          : "gated",
      href: "/markets?symbol=" + underlying,
    });
  }

  for (const row of spot.rows) {
    const key = readWatchInstrumentKey("crypto:spot:" + row.asset.symbol);
    if (!key) continue;
    snapshots.push({
      key,
      currentPrice: row.quote?.last ?? null,
      source: row.quote?.source ?? null,
      asOf: row.quote?.asOf ?? null,
      status: row.quote ? "available" : "unavailable",
      href: "/markets/crypto?symbol=" + row.asset.symbol,
    });
  }

  for (const row of perpetual.rows) {
    const key = readWatchInstrumentKey("crypto:perpetual:" + row.asset.symbol);
    if (!key) continue;
    snapshots.push({
      key,
      currentPrice: row.quote?.markPrice ?? null,
      source: row.quote?.source ?? null,
      asOf: row.quote?.asOf ?? null,
      status: row.quote ? "available" : "unavailable",
      href: "/markets/crypto?symbol=" + row.asset.symbol + "&view=perpetual",
    });
  }

  return (
    <main id="main-content">
      <WorkspaceToolNav current="watchlist" />
      <WatchlistWorkspace
        snapshots={snapshots}
        accountMonitoring={accountMonitoring}
        initialAlertDirection={initialAlertDirection}
      />
    </main>
  );
}
