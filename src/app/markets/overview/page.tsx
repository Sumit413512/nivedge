import type { Metadata } from "next";
import Link from "next/link";
import { MarketModeNav } from "@/components/market/market-mode-nav";
import { readKrakenCryptoMarket } from "@/modules/market-data/crypto-market";
import { readKrakenPerpetualMarket } from "@/modules/market-data/crypto-perpetual";
import { readFxReferences } from "@/modules/market-data/fx-reference";
import { readOptionsWorkspace } from "@/modules/options/option-chain-read-model";
import styles from "./market-overview.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Market Overview",
  description:
    "One NIVEDGE market-status desk for Indian derivatives, public crypto spot and perpetual context, and daily ECB currency references."
};

function money(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Unavailable";
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value < 1 ? 5 : 2
  }).format(value);
}

function number(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Unavailable";
  }
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 6 }).format(value);
}

function compact(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Unavailable";
  }
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2
  }).format(value);
}

function signedPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Unavailable";
  }
  return new Intl.NumberFormat("en-US", {
    signDisplay: "always",
    maximumFractionDigits: 2
  }).format(value) + "%";
}

function latestIso(values: readonly (string | null | undefined)[]): string | null {
  const parsed = values
    .filter((value): value is string => typeof value === "string")
    .map((value) => Date.parse(value))
    .filter(Number.isFinite);
  return parsed.length ? new Date(Math.max(...parsed)).toISOString() : null;
}

function formatIst(value: string | null): string {
  if (!value) return "Unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata"
  }).format(new Date(value));
}

export default async function MarketOverviewPage() {
  const [india, crypto, perpetual, fx] = await Promise.all([
    readOptionsWorkspace(),
    readKrakenCryptoMarket(),
    readKrakenPerpetualMarket(),
    readFxReferences()
  ]);

  const cryptoAvailable = crypto.rows.filter((row) => row.quote !== null);
  const bitcoin = crypto.rows.find((row) => row.asset.symbol === "BTCUSD");
  const ethereum = crypto.rows.find((row) => row.asset.symbol === "ETHUSD");
  const latestCrypto = latestIso(crypto.rows.map((row) => row.quote?.asOf));
  const perpetualAvailable = perpetual.rows.filter((row) => row.quote !== null);
  const bitcoinPerpetual = perpetual.rows.find((row) => row.asset.symbol === "BTCUSD");
  const latestPerpetual = latestIso(perpetual.rows.map((row) => row.quote?.asOf));

  const inr = fx.rows.find((row) => row.currency === "INR");
  const usd = fx.rows.find((row) => row.currency === "USD");
  const sameDateUsdInr =
    inr && usd && inr.date === usd.date ? inr.rate / usd.rate : null;

  const indiaState = india.marketDataConnected
    ? "Market data connected"
    : "Public Option Chain data gated";
  const cryptoState = crypto.externalDataDisabled
    ? "Disabled in isolated rehearsal"
    : cryptoAvailable.length
      ? `${cryptoAvailable.length} of ${crypto.rows.length} public spot quotes available`
      : "Kraken public data unavailable";
  const perpetualState = perpetual.externalDataDisabled
    ? "Disabled in isolated rehearsal"
    : perpetualAvailable.length
      ? `${perpetualAvailable.length} of ${perpetual.rows.length} public perpetual tickers available`
      : "Kraken Futures public data unavailable";
  const fxState =
    fx.status === "available"
      ? "Daily ECB reference set available"
      : fx.status === "partial"
        ? "Partial ECB reference set"
        : fx.status === "disabled"
          ? "Disabled in isolated rehearsal"
          : "ECB reference data unavailable";

  return (
    <main id="main-content" className={styles.page}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Nivedge Markets · unified status</p>
          <h1>One desk for what is live, referenced, and still gated.</h1>
          <p>
            Read public crypto spot and perpetual context, daily currency references and the
            current Indian derivatives boundary without mixing venue data, derivatives state,
            delayed references or broker-gated information into one misleading price feed.
          </p>
        </div>
        <MarketModeNav current="overview" className={styles.modeNav} />
      </header>

      <section className={styles.statusGrid} aria-label="Market coverage status">
        <article>
          <div className={styles.cardTopline}>
            <span>India · Index derivatives</span>
            <strong data-state={india.marketDataConnected ? "live" : "gated"}>
              {india.marketDataConnected ? "Connected" : "Gated"}
            </strong>
          </div>
          <h2>NIFTY / BANKNIFTY / FINNIFTY</h2>
          <p>
            TradingView chart mappings are available. Public Option Chain prices stay disconnected
            until an approved market-data source is active; verified Development broker reads remain
            separate from this public surface.
          </p>
          <dl>
            <div><dt>Status</dt><dd>{indiaState}</dd></div>
            <div><dt>Public chain source</dt><dd>{india.snapshot.sourceLabel ?? "Unavailable"}</dd></div>
            <div><dt>Execution</dt><dd>Paper-first</dd></div>
          </dl>
          <Link href="/markets">Open Indian markets →</Link>
        </article>

        <article>
          <div className={styles.cardTopline}>
            <span>Global · Crypto spot + perpetual</span>
            <strong data-state={cryptoAvailable.length || perpetualAvailable.length ? "live" : "gated"}>
              {cryptoAvailable.length || perpetualAvailable.length ? "Public data" : "Unavailable"}
            </strong>
          </div>
          <h2>Kraken spot + perpetual context</h2>
          <p>
            Spot and perpetual data are read from separate reviewed Kraken public surfaces.
            Venue-specific derivatives context stays distinct from spot prices, and no private
            crypto trading credential or order route is enabled.
          </p>
          <dl>
            <div><dt>BTC spot</dt><dd>{money(bitcoin?.quote?.last)} · {signedPercent(bitcoin?.quote?.change24hPercent)}</dd></div>
            <div><dt>BTC perpetual</dt><dd>{money(bitcoinPerpetual?.quote?.markPrice)}</dd></div>
            <div><dt>Perp open interest</dt><dd>{compact(bitcoinPerpetual?.quote?.openInterest)}</dd></div>
          </dl>
          <Link href="/markets/crypto">Open Crypto →</Link>
        </article>

        <article>
          <div className={styles.cardTopline}>
            <span>Global · FX reference</span>
            <strong data-state={fx.rows.length ? "reference" : "gated"}>
              {fx.rows.length ? "Daily reference" : "Unavailable"}
            </strong>
          </div>
          <h2>ECB reference desk</h2>
          <p>
            Daily reference observations are sourced through the reviewed Frankfurter/ECB adapter.
            They are not live bid/ask quotes and are never used as a broker fill price.
          </p>
          <dl>
            <div><dt>EUR / INR</dt><dd>{number(inr?.rate)}</dd></div>
            <div><dt>USD / INR cross</dt><dd>{number(sameDateUsdInr)}</dd></div>
            <div><dt>Publication</dt><dd>{inr?.date ?? "Unavailable"}</dd></div>
          </dl>
          <Link href="/markets/fx">Open FX reference →</Link>
        </article>
      </section>

      <section className={styles.matrix} aria-labelledby="source-matrix-title">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>Source and execution matrix</p>
            <h2 id="source-matrix-title">Different data classes stay visibly different.</h2>
          </div>
          <p>
            The overview reuses existing adapters. It does not create fallback prices when a
            provider is unavailable.
          </p>
        </div>
        <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Market source matrix">
          <table>
            <thead>
              <tr>
                <th scope="col">Surface</th>
                <th scope="col">Current state</th>
                <th scope="col">Source</th>
                <th scope="col">Freshness</th>
                <th scope="col">Execution boundary</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Indian derivatives</th>
                <td>{indiaState}</td>
                <td>{india.snapshot.sourceLabel ?? "No public chain provider"}</td>
                <td>{india.snapshot.asOf ? formatIst(india.snapshot.asOf) : "Unavailable"}</td>
                <td>Paper-first; broker order submission disabled</td>
              </tr>
              <tr>
                <th scope="row">Crypto spot</th>
                <td>{cryptoState}</td>
                <td>Kraken Spot REST</td>
                <td>{formatIst(latestCrypto)}</td>
                <td>Public market data only; private trading disabled</td>
              </tr>
              <tr>
                <th scope="row">Crypto perpetual</th>
                <td>{perpetualState}</td>
                <td>Kraken Futures REST</td>
                <td>{formatIst(latestPerpetual)}</td>
                <td>Public derivatives context only; leverage and private trading disabled</td>
              </tr>
              <tr>
                <th scope="row">FX reference</th>
                <td>{fxState}</td>
                <td>ECB via Frankfurter</td>
                <td>{inr?.date ?? "Unavailable"}</td>
                <td>Reference-only; not a tradable quote</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.workflow}>
        <div>
          <p className={styles.eyebrow}>Connected workflow</p>
          <h2>Move from market context to evidence and paper risk.</h2>
        </div>
        <div className={styles.workflowLinks}>
          <Link href="/research"><span>01</span><strong>Research</strong><small>Inspect eligible evidence</small></Link>
          <Link href="/trader#paper-trade"><span>02</span><strong>Paper plan</strong><small>Model entry, stop, target and friction</small></Link>
          <Link href="/paper-trades"><span>03</span><strong>Journal</strong><small>Review drafts, simulated positions and outcomes</small></Link>
          <Link href="/brokers"><span>04</span><strong>Providers</strong><small>Check broker and data readiness</small></Link>
        </div>
      </section>
    </main>
  );
}
