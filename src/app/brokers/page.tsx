import type { Metadata } from "next";
import Link from "next/link";
import { WorkspaceToolNav } from "@/components/workspace-tool-nav";
import { publicBrokerReadiness } from "@/modules/brokers/public-provider-readiness";
import styles from "./brokers-page.module.css";

export const metadata: Metadata = {
  title: "Broker Connections",
  description: "Review NIVEDGE broker integration status, official authorization paths and the separation between account access and live execution."
};

const capabilities = [
  ["Real market charts", "Available", "TradingView-backed charts are available for reviewed Indian and crypto instruments."],
  ["Currency reference rates", "Available", "Daily ECB reference rates via Frankfurter for macro research; not executable quotes or live FX prices."],
  ["Crypto public market data", "Available", "Kraken public spot ticker/order-book data and public perpetual derivatives context power the crypto workspace without private trading credentials."],
  ["Indian broker market data", "Connection-gated", "Zerodha full-quote snapshots expose LTP, OHLC and 5-level depth after authenticated broker connection. The Development control plane also supports a bounded user-scoped NIFTY/BANKNIFTY/FINNIFTY Option Chain snapshot; it is not a platform-wide licensed feed. Streaming remains a separate WebSocket phase. Upstox V3 also requires an authenticated market-data session."],
  ["Broker authorization plumbing", "Deployed", "The Zerodha read-only Development control plane is deployed; provider app credentials still gate activation."],
  ["Account and holdings read", "Development-gated", "Zerodha profile, holdings and positions are available only after approved app credentials, fresh AAL2 and a real broker session."],
  ["Broker session lifecycle", "Development-gated", "Disconnect immediately blocks NIVEDGE reads, then invalidates the Zerodha API session; transient provider failures stay visible as revocation-pending."],
  ["Live order submission", "Disabled", "This release does not send broker orders."]
] as const;

export default function BrokersPage() {
  return (
    <main id="main-content" className={styles.page}>
      <WorkspaceToolNav current="brokers" />
      <section className={styles.hero} aria-labelledby="brokers-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Broker connectivity</p>
          <h1 id="brokers-title">Wire the broker. Keep execution controlled.</h1>
          <p>
            NIVEDGE now exposes real Indian and crypto market charts, public crypto spot and perpetual derivatives context,
            and a provider-specific broker/exchange integration map. Broker login will activate only through the provider&apos;s
            official authorization flow after the required credentials or partner approval
            are available.
          </p>
          <div className={styles.actions}>
            <Link className={styles.primaryAction} href="/trader?symbol=NIFTY">
              Open Market Chart <span aria-hidden="true">→</span>
            </Link>
            <Link className={styles.secondaryAction} href="/markets/crypto">Crypto Markets</Link>
            <Link className={styles.secondaryAction} href="/markets/fx">FX reference</Link>
            <Link className={styles.secondaryAction} href="/paper-trades">Paper Trades</Link>
          </div>
        </div>
        <aside className={styles.boundaryCard} aria-label="Current broker boundary">
          <span className={styles.boundaryLabel}>Current release</span>
          <strong>Market data visible · broker execution gated</strong>
          <dl>
            <div><dt>External charts</dt><dd>India + crypto</dd></div>
            <div><dt>Kraken public data</dt><dd>Spot + perpetual active</dd></div>
            <div><dt>Broker credentials</dt><dd>Not provisioned here</dd></div>
            <div><dt>Order mode</dt><dd>Paper-only</dd></div>
          </dl>
          <p>Connecting an account will never silently turn on live order submission.</p>
        </aside>
      </section>

      <section className={styles.providerSection} aria-labelledby="providers-title">
        <div className={styles.sectionHeading}>
          <div><p className={styles.eyebrow}>Official API paths</p><h2 id="providers-title">Broker integrations, provider by provider.</h2></div>
          <p>
            These states reflect provider requirements and public-data contracts reviewed on 1–2 December 2026.
            NIVEDGE does not fabricate a connection when the provider still requires an app
            credential, partner onboarding or external approval.
          </p>
        </div>
        <div className={styles.providerGrid}>
          {publicBrokerReadiness.map((broker, index) => (
            <article key={broker.code}>
              <span className={styles.providerIndex}>{String(index + 1).padStart(2, "0")}</span>
              <div>
                <span className={styles.stage}>{broker.authorization}</span>
                <h3>{broker.displayName}</h3>
                <p>{broker.note}</p>
                {broker.code === "upstox" ? <a href="https://upstox.com/developer/api-documentation/api-usage-policy/" target="_blank" rel="noopener noreferrer">Official API usage policy</a> : null}
              </div>
              <div className={styles.providerStatus}>
                <strong>{broker.statusLabel}</strong>
                <span>Reviewed {broker.reviewedAt}</span>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.capabilitySection} aria-labelledby="capabilities-title">
        <div>
          <p className={styles.eyebrow}>Capability boundary</p>
          <h2 id="capabilities-title">Data access is not order permission.</h2>
          <p>
            A real chart can be shown before a broker account is connected. A broker account
            can later be connected for read access without granting NIVEDGE permission to place
            a live order.
          </p>
          <Link href="/security">Review trust &amp; account safety <span aria-hidden="true">→</span></Link>
        </div>
        <div className={styles.capabilityTable} role="table" aria-label="Current broker capabilities">
          <div className={styles.tableHeader} role="row"><span role="columnheader">Capability</span><span role="columnheader">Status</span><span role="columnheader">Meaning</span></div>
          {capabilities.map(([capability, status, meaning]) => (
            <div className={styles.tableRow} role="row" key={capability}>
              <strong role="cell">{capability}</strong>
              <span role="cell" data-available={status === "Available"}>{status}</span>
              <p role="cell">{meaning}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.sequence} aria-labelledby="sequence-title">
        <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>Connection sequence</p><h2 id="sequence-title">What the live broker flow will do.</h2></div></div>
        <ol>
          <li><span>01</span><strong>Provider login</strong><p>Open the broker&apos;s official login/consent page. NIVEDGE never asks for the broker password.</p></li>
          <li><span>02</span><strong>Server token exchange</strong><p>Exchange the returned authorization code or request token only on NIVEDGE&apos;s server.</p></li>
          <li><span>03</span><strong>Encrypted account session</strong><p>Store only the minimum scoped credential material and expose masked connection state to the browser.</p></li>
          <li><span>04</span><strong>Read before execute</strong><p>Enable profile/portfolio/market reads first. Live order submission remains a separate AAL2 + policy gate.</p></li>
        </ol>
      </section>
    </main>
  );
}
