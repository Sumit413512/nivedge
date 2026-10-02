import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Options",
  description:
    "NIVEDGE options workspace for Indian index and stock options with paper-first planning."
};

const chainColumns = [
  "Call LTP",
  "Call OI",
  "Call IV",
  "Strike",
  "Put IV",
  "Put OI",
  "Put LTP"
] as const;

export default function OptionsPage() {
  return (
    <main id="main-content" className="content-page page-frame">
      <section className="content-hero compact-hero" aria-labelledby="options-title">
        <p className="kicker">Options · Primary market</p>
        <h1 id="options-title">A familiar option chain, built into the trading workspace.</h1>
        <p>
          NIFTY, BANK NIFTY and stock-options workflows are the first product
          priority. The production chain will show only sourced market data;
          until that feed is connected, live-looking prices stay unavailable.
        </p>
        <div className="hero-actions">
          <Link className="primary-link" href="/trader">
            Open workspace <span aria-hidden="true">→</span>
          </Link>
          <Link className="text-link" href="/brokers">Broker connections</Link>
        </div>
      </section>

      <section className="definition-callout" aria-label="Options workspace status">
        <span>Current status</span>
        <p>
          Workspace shell ready. Live option-chain data is not connected yet,
          so NIVEDGE will not fill this screen with sample premiums, OI or Greeks.
        </p>
      </section>

      <section className="content-section" aria-labelledby="chain-title">
        <p className="kicker">Option chain</p>
        <h2 id="chain-title">What the working screen will contain.</h2>
        <div className="stressor-grid" role="list" aria-label="Option chain features">
          <article role="listitem">
            <h3>Underlying & expiry</h3>
            <p>Fast switching across supported indices, stocks and expiries with days-to-expiry shown clearly.</p>
          </article>
          <article role="listitem">
            <h3>ATM-centered strikes</h3>
            <p>Keep the nearest strikes in view and make ITM, ATM and OTM easy to scan without excessive colour.</p>
          </article>
          <article role="listitem">
            <h3>Greeks & IV</h3>
            <p>Delta, Gamma, Theta, Vega and implied volatility when those fields are supplied by an approved source.</p>
          </article>
          <article role="listitem">
            <h3>OI & volume</h3>
            <p>Open interest, change in OI, volume, bid/ask and liquidity context in trader-friendly units.</p>
          </article>
          <article role="listitem">
            <h3>Positions on the chain</h3>
            <p>Paper positions first; live broker positions later, with unmistakable labels separating the two.</p>
          </article>
          <article role="listitem">
            <h3>Basket & strategy plan</h3>
            <p>Build multi-leg paper plans before any provider-specific live basket flow is enabled.</p>
          </article>
        </div>
      </section>

      <section className="content-section" aria-labelledby="preview-title">
        <p className="kicker">Chain preview</p>
        <h2 id="preview-title">Structure first. Real data when connected.</h2>
        <div className="empty-ledger">
          <div className="empty-ledger-head">
            <span>NIFTY · Expiry unavailable</span>
            <span>Market feed not connected</span>
          </div>
          <div className="empty-ledger-body">
            <span className="empty-index">ATM</span>
            <div>
              <h2>Option-chain prices are unavailable.</h2>
              <p>
                The production workspace will populate {chainColumns.join(", ")}
                {" "}only from an approved market-data source. This empty state is intentional.
              </p>
            </div>
          </div>
          <div className="empty-ledger-foot">
            <Link href="/trader">Use paper planning in the trader workspace →</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
