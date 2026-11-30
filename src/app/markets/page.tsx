import type { Metadata } from "next";
import { readOptionsWorkspace } from "@/modules/options/option-chain-read-model";
import { readExpiry, readOptionSide, readUnderlying } from "@/modules/options/instrument-context";
import { MarketDiscovery } from "./market-discovery";

export const metadata: Metadata = { title: "Markets" };

export default async function MarketsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, model] = await Promise.all([searchParams, readOptionsWorkspace()]);
  const symbol = readUnderlying(params.symbol) ?? model.snapshot.underlying;
  const expiry = readExpiry(params.expiry);
  const strikeValue = typeof params.strike === "string" && /^[0-9]{1,12}(?:\.[0-9]{1,4})?$/.test(params.strike) ? Number(params.strike) : 0;
  const strike = expiry && strikeValue > 0 ? strikeValue : undefined;
  const optionSide = strike ? readOptionSide(params.option) : undefined;
  return (
    <main id="main-content" className="page-frame terminal-page market-desk">
      <header className="market-desk-heading">
        <div><p className="kicker">India · Index derivatives</p><h1>Markets</h1></div>
        <p>Find an index, inspect the option chain, and prepare a paper trade.</p>
      </header>
      <MarketDiscovery model={model} symbol={symbol} expiry={expiry} strike={strike} optionSide={optionSide} />
    </main>
  );
}
