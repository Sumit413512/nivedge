import type { Metadata } from "next";
import Link from "next/link";
import { TradingViewAdvancedChart } from "@/components/market/tradingview-advanced-chart";
import {
  cryptoMarketAssets,
  readCryptoMarketSymbol,
  readKrakenCryptoMarket,
  readKrakenOrderBook
} from "@/modules/market-data/crypto-market";
import { resolveTradingViewSymbol } from "@/modules/market-data/tradingview-symbol";
import styles from "./crypto-market.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Crypto Markets",
  description: "Live public crypto spot context with Kraken market data and TradingView charts."
};

function usd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "Unavailable";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value < 1 ? 5 : 2
  }).format(value);
}

function compact(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "Unavailable";
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(value);
}

function pct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "Unavailable";
  return new Intl.NumberFormat("en-US", { signDisplay: "always", maximumFractionDigits: 2 }).format(value) + "%";
}

export default async function CryptoMarketsPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const requested = readCryptoMarketSymbol(params.symbol);
  const symbol = requested ?? "BTCUSD";
  const selectedAsset = cryptoMarketAssets.find(asset => asset.symbol === symbol) ?? cryptoMarketAssets[0];
  const [snapshot, orderBook] = await Promise.all([
    readKrakenCryptoMarket(),
    readKrakenOrderBook(selectedAsset)
  ]);
  const row = snapshot.rows.find(item => item.asset.symbol === symbol) ?? snapshot.rows[0];
  const quote = row.quote;
  const chartSymbol = resolveTradingViewSymbol({ symbol: row.asset.symbol, market: "KRAKEN" });

  return (
    <main id="main-content" className={styles.page}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Global markets · Crypto spot</p>
          <h1>Crypto market desk</h1>
          <p>
            Compare real public spot-market context from Kraken with an external TradingView chart.
            Prices can differ across venues, so NIVEDGE always shows the source instead of presenting one venue as the whole market.
          </p>
        </div>
        <nav className={styles.modeNav} aria-label="Market type">
          <Link href="/markets">Indian markets</Link>
          <Link href="/markets/crypto" aria-current="page">Crypto</Link>
          <Link href="/brokers">Broker connections</Link>
        </nav>
      </header>

      <section className={styles.assetStrip} aria-label="Crypto instruments">
        {cryptoMarketAssets.map(asset => (
          <Link
            key={asset.symbol}
            href={"/markets/crypto?symbol=" + asset.symbol}
            aria-current={asset.symbol === row.asset.symbol ? "page" : undefined}
          >
            <span>{asset.base}</span>
            <strong>{asset.name}</strong>
            <small>{asset.symbol}</small>
          </Link>
        ))}
      </section>

      <section className={styles.quotePanel} aria-labelledby="crypto-instrument-title">
        <div className={styles.identity}>
          <span className={styles.assetMark} aria-hidden="true">{row.asset.base.slice(0,2)}</span>
          <div>
            <p>{row.asset.name} / US Dollar</p>
            <h2 id="crypto-instrument-title">{row.asset.symbol}</h2>
          </div>
          <div className={styles.price}>
            <span>Last price</span>
            <strong>{usd(quote?.last)}</strong>
            <small data-positive={quote ? quote.change24hPercent >= 0 : undefined}>{pct(quote?.change24hPercent)} 24h</small>
          </div>
        </div>
        <dl className={styles.quoteGrid}>
          <div><dt>Bid</dt><dd>{usd(quote?.bid)}</dd></div>
          <div><dt>Ask</dt><dd>{usd(quote?.ask)}</dd></div>
          <div><dt>24h high</dt><dd>{usd(quote?.high24h)}</dd></div>
          <div><dt>24h low</dt><dd>{usd(quote?.low24h)}</dd></div>
          <div><dt>24h volume</dt><dd>{compact(quote?.volume24h)} {row.asset.base}</dd></div>
          <div><dt>Source</dt><dd>{quote?.source ?? (snapshot.externalDataDisabled ? "Disabled in isolated rehearsal" : "Kraken unavailable")}</dd></div>
        </dl>
        <p className={styles.freshness}>
          {quote
            ? "Public spot snapshot refreshed at " + new Intl.DateTimeFormat("en-IN", {
                timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit"
              }).format(new Date(quote.asOf)) + " IST."
            : "No price is fabricated when the public provider cannot be reached."}
        </p>
      </section>

      <section className={styles.depthPanel} aria-labelledby="crypto-depth-title">
        <header>
          <div>
            <p className={styles.eyebrow}>Venue order book</p>
            <h2 id="crypto-depth-title">{row.asset.name} market depth</h2>
          </div>
          <div className={styles.spread}>
            <span>Best bid/ask spread</span>
            <strong>
              {orderBook?.spread === null || orderBook?.spread === undefined
                ? "Unavailable"
                : usd(orderBook.spread)}
            </strong>
            <small>
              {orderBook?.spreadPercent === null || orderBook?.spreadPercent === undefined
                ? "Kraken public depth unavailable"
                : orderBook.spreadPercent.toFixed(4) + "% of midpoint"}
            </small>
          </div>
        </header>
        <div className={styles.depthGrid}>
          <div>
            <h3>Bids</h3>
            <div className={styles.depthTable}>
              <table>
                <thead><tr><th>Price</th><th>Volume</th></tr></thead>
                <tbody>
                  {orderBook?.bids.length ? orderBook.bids.map((level,index) => (
                    <tr key={"bid:" + index + ":" + level.price}>
                      <td>{usd(level.price)}</td><td>{compact(level.volume)} {row.asset.base}</td>
                    </tr>
                  )) : <tr><td colSpan={2}>No public bid depth available.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h3>Asks</h3>
            <div className={styles.depthTable}>
              <table>
                <thead><tr><th>Price</th><th>Volume</th></tr></thead>
                <tbody>
                  {orderBook?.asks.length ? orderBook.asks.map((level,index) => (
                    <tr key={"ask:" + index + ":" + level.price}>
                      <td>{usd(level.price)}</td><td>{compact(level.volume)} {row.asset.base}</td>
                    </tr>
                  )) : <tr><td colSpan={2}>No public ask depth available.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <p className={styles.freshness}>
          {orderBook
            ? "Kraken top-5 public order book snapshot refreshed at " + new Intl.DateTimeFormat("en-IN", {
                timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit"
              }).format(new Date(orderBook.asOf)) + " IST."
            : snapshot.externalDataDisabled
              ? "Public order-book requests are disabled in the isolated product rehearsal."
              : "No order-book levels are fabricated when Kraken depth is unavailable."}
        </p>
      </section>

      <section className={styles.chartPanel} aria-labelledby="crypto-chart-title">
        <header>
          <div>
            <p className={styles.eyebrow}>Interactive market chart</p>
            <h2 id="crypto-chart-title">{row.asset.name} chart</h2>
          </div>
          <span>TradingView · Kraken venue mapping</span>
        </header>
        {chartSymbol ? (
          <TradingViewAdvancedChart symbol={chartSymbol} label={row.asset.name + " / USD"} />
        ) : (
          <p className={styles.unavailable}>No reviewed external chart mapping is available for this crypto instrument.</p>
        )}
      </section>

      <section className={styles.boundary}>
        <div>
          <p className={styles.eyebrow}>Integration boundary</p>
          <h2>Market data is live. Crypto execution is not.</h2>
        </div>
        <p>
          Kraken public REST data and the TradingView chart can be used without a private exchange credential.
          NIVEDGE does not request a Kraken API secret here and does not place crypto orders. Indian broker connectivity
          remains separately managed through the broker workspace.
        </p>
        <Link href="/brokers">Review broker and exchange integrations →</Link>
      </section>
    </main>
  );
}
