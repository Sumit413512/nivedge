import type { Metadata } from "next";
import { readOptionsWorkspace } from "@/modules/options/option-chain-read-model";
import { readUnderlying } from "@/modules/options/instrument-context";
import { MarketDiscovery } from "./market-discovery";

export const metadata: Metadata = { title: "Markets" };

export default async function MarketsPage({ searchParams }: { searchParams: Promise<{ symbol?: string | string[] }> }) {
  const [params, model] = await Promise.all([searchParams, readOptionsWorkspace()]);
  return (
    <main id="main-content" className="page-frame terminal-page">
      <header className="terminal-heading">
        <p className="kicker">India · Index derivatives</p>
        <h1>Markets</h1>
        <p>Find an index, check its data and open the option chain.</p>
      </header>
      <MarketDiscovery model={model} symbol={readUnderlying(params.symbol) ?? model.snapshot.underlying} />
    </main>
  );
}
