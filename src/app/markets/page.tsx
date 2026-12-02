import type { Metadata } from "next";
import Link from "next/link";
import { readOptionsWorkspace } from "@/modules/options/option-chain-read-model";
import { readExpiry, readOptionSide, readUnderlying } from "@/modules/options/instrument-context";
import { MarketDiscovery } from "./market-discovery";
import { TradingViewAdvancedChart } from "@/components/market/tradingview-advanced-chart";
import { resolveTradingViewSymbol } from "@/modules/market-data/tradingview-symbol";

export const metadata: Metadata = { title: "Markets" };

export default async function MarketsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, model] = await Promise.all([searchParams, readOptionsWorkspace()]);
  const symbol = readUnderlying(params.symbol) ?? model.snapshot.underlying;
  const expiry = readExpiry(params.expiry);
  const strikeValue = typeof params.strike === "string" && /^[0-9]{1,12}(?:\.[0-9]{1,4})?$/.test(params.strike) ? Number(params.strike) : 0;
  const strike = expiry && strikeValue > 0 ? strikeValue : undefined;
  const optionSide = strike ? readOptionSide(params.option) : undefined;
  const chartSymbol = resolveTradingViewSymbol({ symbol });
  return (
    <main id="main-content" className="page-frame terminal-page market-desk">
      <header className="market-desk-heading">
        <div><p className="kicker">India · Index derivatives</p><h1>Markets</h1></div>
        <div className="market-desk-heading-copy">
          <p>Find an index, inspect the option chain, view its external market chart, and prepare a paper trade.</p>
          <nav className="market-mode-nav" aria-label="Market type">
            <Link href="/markets" aria-current="page">Indian markets</Link>
            <Link href="/markets/crypto">Crypto</Link>
            <Link href="/markets/fx">FX reference</Link>
          </nav>
        </div>
      </header>
      <MarketDiscovery model={model} symbol={symbol} expiry={expiry} strike={strike} optionSide={optionSide} />
      {chartSymbol ? (
        <section className="market-live-chart" aria-labelledby="market-chart-title">
          <header>
            <div><p className="kicker">External market chart</p><h2 id="market-chart-title">{symbol} chart</h2></div>
            <span>TradingView · reviewed exchange mapping</span>
          </header>
          <TradingViewAdvancedChart symbol={chartSymbol} label={symbol} />
        </section>
      ) : null}
    </main>
  );
}
