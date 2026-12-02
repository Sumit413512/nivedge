import type { Metadata } from "next";
import Link from "next/link";
import { TradingViewAdvancedChart } from "@/components/market/tradingview-advanced-chart";
import { LiveCryptoStream } from "@/components/market/live-crypto-stream";
import { MarketModeNav } from "@/components/market/market-mode-nav";
import {
  cryptoMarketAssets,
  readCryptoMarketSymbol,
  readKrakenCryptoMarket,
  readKrakenOrderBook
} from "@/modules/market-data/crypto-market";
import { readKrakenPerpetualMarket } from "@/modules/market-data/crypto-perpetual";
import { resolveTradingViewSymbol } from "@/modules/market-data/tradingview-symbol";
import styles from "./crypto-market.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Crypto Markets",
  description:
    "Public Kraken crypto spot and perpetual context with venue-specific provenance and paper-first execution boundaries."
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
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2
  }).format(value);
}

function pct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "Unavailable";
  return new Intl.NumberFormat("en-US", {
    signDisplay: "always",
    maximumFractionDigits: 2
  }).format(value) + "%";
}

function decimal(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "Unavailable";
  return new Intl.NumberFormat("en-US", {
    signDisplay: "exceptZero",
    maximumFractionDigits: 10
  }).format(value);
}

function ist(value: string | null | undefined): string {
  if (!value) return "Unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).format(new Date(value)) + " IST";
}

export default async function CryptoMarketsPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const requested = readCryptoMarketSymbol(params.symbol);
  const symbol = requested ?? "BTCUSD";
  const view = params.view === "perpetual" ? "perpetual" : "spot";
  const selectedAsset =
    cryptoMarketAssets.find((asset) => asset.symbol === symbol) ??
    cryptoMarketAssets[0];

  const [spotSnapshot, orderBook, perpetualSnapshot] = await Promise.all([
    view === "spot" ? readKrakenCryptoMarket() : Promise.resolve(null),
    view === "spot" ? readKrakenOrderBook(selectedAsset) : Promise.resolve(null),
    view === "perpetual" ? readKrakenPerpetualMarket() : Promise.resolve(null)
  ]);

  const spotRow =
    spotSnapshot?.rows.find((item) => item.asset.symbol === symbol) ??
    spotSnapshot?.rows[0] ??
    null;
  const quote = spotRow?.quote ?? null;
  const perpetualRow =
    perpetualSnapshot?.rows.find((item) => item.asset.symbol === symbol) ??
    null;
  const perpetual = perpetualRow?.quote ?? null;
  const chartSymbol =
    view === "spot"
      ? resolveTradingViewSymbol({
          symbol: selectedAsset.symbol,
          market: "KRAKEN"
        })
      : null;

  return (
    <main id="main-content" className={styles.page}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Global markets · Crypto</p>
          <h1>Crypto market desk</h1>
          <p>
            Separate Kraken spot context from Kraken perpetual derivatives.
            NIVEDGE keeps venue, instrument type, source and execution boundary
            visible instead of presenting one crypto price as the whole market.
          </p>
        </div>
        <MarketModeNav current="crypto" className={styles.modeNav} />
      </header>

      <nav className={styles.segmentSwitch} aria-label="Crypto market segment">
        <Link
          href={"/markets/crypto?symbol=" + selectedAsset.symbol}
          aria-current={view === "spot" ? "page" : undefined}
        >
          Spot
          <small>Kraken exchange</small>
        </Link>
        <Link
          href={"/markets/crypto?symbol=" + selectedAsset.symbol + "&view=perpetual"}
          aria-current={view === "perpetual" ? "page" : undefined}
        >
          Perpetual
          <small>Kraken derivatives</small>
        </Link>
      </nav>

      <section className={styles.assetStrip} aria-label="Crypto instruments">
        {cryptoMarketAssets.map((asset) => (
          <Link
            key={asset.symbol}
            href={
              "/markets/crypto?symbol=" +
              asset.symbol +
              (view === "perpetual" ? "&view=perpetual" : "")
            }
            aria-current={
              asset.symbol === selectedAsset.symbol ? "page" : undefined
            }
          >
            <span>{asset.base}</span>
            <strong>{asset.name}</strong>
            <small>{asset.symbol}</small>
          </Link>
        ))}
      </section>

      {view === "spot" ? (
        <>
          <section
            className={styles.quotePanel}
            aria-labelledby="crypto-instrument-title"
          >
            <div className={styles.identity}>
              <span className={styles.assetMark} aria-hidden="true">
                {selectedAsset.base.slice(0, 2)}
              </span>
              <div>
                <p>{selectedAsset.name} / US Dollar · Spot</p>
                <h2 id="crypto-instrument-title">{selectedAsset.symbol}</h2>
              </div>
              <div className={styles.price}>
                <span>Last price</span>
                <strong>{usd(quote?.last)}</strong>
                <small
                  data-positive={
                    quote ? quote.change24hPercent >= 0 : undefined
                  }
                >
                  {pct(quote?.change24hPercent)} 24h
                </small>
              </div>
            </div>
            <dl className={styles.quoteGrid}>
              <div><dt>Bid</dt><dd>{usd(quote?.bid)}</dd></div>
              <div><dt>Ask</dt><dd>{usd(quote?.ask)}</dd></div>
              <div><dt>24h high</dt><dd>{usd(quote?.high24h)}</dd></div>
              <div><dt>24h low</dt><dd>{usd(quote?.low24h)}</dd></div>
              <div><dt>24h volume</dt><dd>{compact(quote?.volume24h)} {selectedAsset.base}</dd></div>
              <div>
                <dt>Source</dt>
                <dd>
                  {quote?.source ??
                    (spotSnapshot?.externalDataDisabled
                      ? "Disabled in isolated rehearsal"
                      : "Kraken unavailable")}
                </dd>
              </div>
            </dl>
            <p className={styles.freshness}>
              {quote
                ? "Public spot snapshot refreshed at " + ist(quote.asOf) + "."
                : "No price is fabricated when the public provider cannot be reached."}
            </p>
          </section>

          <LiveCryptoStream
            symbol={selectedAsset.symbol}
            base={selectedAsset.base}
            enabled={!spotSnapshot?.externalDataDisabled}
            initialLast={quote?.last ?? null}
            initialBid={quote?.bid ?? null}
            initialAsk={quote?.ask ?? null}
            initialChangePercent={quote?.change24hPercent ?? null}
            initialBids={(orderBook?.bids ?? []).map((level) => ({
              price: level.price,
              qty: level.volume
            }))}
            initialAsks={(orderBook?.asks ?? []).map((level) => ({
              price: level.price,
              qty: level.volume
            }))}
          />

          <section className={styles.chartPanel} aria-labelledby="crypto-chart-title">
            <header>
              <div>
                <p className={styles.eyebrow}>Interactive market chart</p>
                <h2 id="crypto-chart-title">{selectedAsset.name} spot chart</h2>
              </div>
              <span>TradingView · Kraken spot venue mapping</span>
            </header>
            {chartSymbol ? (
              <TradingViewAdvancedChart
                symbol={chartSymbol}
                label={selectedAsset.name + " / USD"}
              />
            ) : (
              <p className={styles.unavailable}>
                No reviewed external chart mapping is available for this crypto
                instrument.
              </p>
            )}
          </section>
        </>
      ) : (
        <>
          <section
            className={styles.derivativePanel}
            aria-labelledby="crypto-perpetual-title"
          >
            <div className={styles.identity}>
              <span className={styles.assetMark} aria-hidden="true">
                {selectedAsset.base.slice(0, 2)}
              </span>
              <div>
                <p>{selectedAsset.name} / US Dollar · Perpetual</p>
                <h2 id="crypto-perpetual-title">{selectedAsset.symbol}</h2>
              </div>
              <div className={styles.price}>
                <span>Mark price</span>
                <strong>{usd(perpetual?.markPrice)}</strong>
                <small>
                  {perpetual
                    ? perpetual.suspended
                      ? "Suspended"
                      : perpetual.postOnly
                        ? "Post-only"
                        : "Trading"
                    : "Unavailable"}
                </small>
              </div>
            </div>
            <dl className={styles.derivativeGrid}>
              <div><dt>Index price</dt><dd>{usd(perpetual?.indexPrice)}</dd></div>
              <div><dt>Bid</dt><dd>{usd(perpetual?.bid)}</dd></div>
              <div><dt>Ask</dt><dd>{usd(perpetual?.ask)}</dd></div>
              <div><dt>Open interest</dt><dd>{compact(perpetual?.openInterest)}</dd></div>
              <div><dt>24h volume</dt><dd>{compact(perpetual?.volume24h)}</dd></div>
              <div><dt>Funding rate · absolute</dt><dd>{decimal(perpetual?.fundingRate)}</dd></div>
              <div><dt>Next funding estimate · absolute</dt><dd>{decimal(perpetual?.fundingRatePrediction)}</dd></div>
              <div>
                <dt>Market state</dt>
                <dd>
                  {perpetual
                    ? perpetual.suspended
                      ? "Suspended"
                      : perpetual.postOnly
                        ? "Post-only"
                        : "Trading"
                    : "Unavailable"}
                </dd>
              </div>
              <div><dt>Venue symbol</dt><dd>{perpetual?.venueSymbol ?? "Unavailable"}</dd></div>
              <div>
                <dt>Source</dt>
                <dd>
                  {perpetual?.source ??
                    (perpetualSnapshot?.externalDataDisabled
                      ? "Disabled in isolated rehearsal"
                      : "Kraken Futures unavailable")}
                </dd>
              </div>
            </dl>
            <div className={styles.derivativeNotice}>
              <strong>Funding values are provider-defined absolute rates.</strong>
              <p>
                NIVEDGE shows Kraken Futures&apos; current and predicted values
                without relabelling them as a percentage. Open interest and
                market state are venue-specific derivatives context, not spot
                exchange facts.
              </p>
            </div>
            <p className={styles.freshness}>
              {perpetual
                ? "Kraken Futures snapshot observed at " + ist(perpetual.asOf) + "."
                : "No derivative value is fabricated when the public provider cannot be reached or the selected perpetual is unavailable."}
            </p>
          </section>

          <section className={styles.chartPanel} aria-labelledby="perpetual-chart-title">
            <header>
              <div>
                <p className={styles.eyebrow}>Chart boundary</p>
                <h2 id="perpetual-chart-title">{selectedAsset.name} perpetual chart</h2>
              </div>
              <span>Futures mapping not yet activated</span>
            </header>
            <p className={styles.unavailable}>
              NIVEDGE will not reuse the Kraken spot TradingView mapping as a
              perpetual-futures chart. A futures chart will appear only after
              its venue symbol mapping is independently reviewed.
            </p>
          </section>
        </>
      )}

      <section className={styles.boundary}>
        <div>
          <p className={styles.eyebrow}>Integration boundary</p>
          <h2>
            {view === "spot"
              ? "Market data is live. Crypto execution is not."
              : "Derivatives context is public. Leveraged execution is not."}
          </h2>
        </div>
        <p>
          {view === "spot"
            ? "Kraken public REST snapshots and the shared WebSocket stream can be used without a private exchange credential. NIVEDGE does not request a Kraken API secret here and does not place crypto orders."
            : "Kraken Futures public ticker data can be read without a private trading credential. NIVEDGE does not request a derivatives API secret here, does not expose leverage controls and does not place or manage futures orders."}
          {" "}Indian broker connectivity remains separately managed through
          the broker workspace.
        </p>
        <Link href="/brokers">Review broker and exchange integrations →</Link>
      </section>
    </main>
  );
}
