import type { Metadata } from "next";
import Link from "next/link";
import styles from "./brokers-page.module.css";

export const metadata: Metadata = {
  title: "Broker Readiness",
  description: "Review NIVEDGE broker readiness while keeping paper and live trading explicitly separate."
};

const brokers = [
  { name: "Zerodha", sequence: "01", stage: "First readiness target", note: "Authorization, reconnection and revocation must pass production review before activation." },
  { name: "Upstox", sequence: "02", stage: "Planned next", note: "Provider-specific account and order compatibility remains staged behind the first release." },
  { name: "Dhan", sequence: "03", stage: "Planned next", note: "Indian options workflows remain a readiness target, not an active connection." }
] as const;

const capabilities = [
  ["Broker authorization", "Not available", "No provider login is exposed"],
  ["Account and holdings read", "Not available", "No broker account is connected"],
  ["Paper planning", "Available", "Independent of broker access"],
  ["Live order submission", "Disabled", "No live orders leave NIVEDGE"]
] as const;

export default function BrokersPage() {
  return (
    <main id="main-content" className={styles.page}>
      <section className={styles.hero} aria-labelledby="brokers-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Broker readiness</p>
          <h1 id="brokers-title">Connect only when the control layer is ready.</h1>
          <p>NIVEDGE is paper-first today. Broker authorization, account reads and live execution stay unavailable until provider access and production controls are separately approved and verified.</p>
          <div className={styles.actions}>
            <Link className={styles.primaryAction} href="/paper-trades">Continue Paper Trading <span aria-hidden="true">→</span></Link>
            <Link className={styles.secondaryAction} href="/account">Return to Account</Link>
          </div>
        </div>
        <aside className={styles.boundaryCard} aria-label="Current broker boundary">
          <span className={styles.boundaryLabel}>Current release</span>
          <strong>Not connected</strong>
          <dl>
            <div><dt>Credentials stored</dt><dd>No</dd></div>
            <div><dt>Broker session</dt><dd>None</dd></div>
            <div><dt>Order mode</dt><dd>Paper-only</dd></div>
          </dl>
          <p>This is a product availability boundary, not a provider-outage message.</p>
        </aside>
      </section>

      <section className={styles.providerSection} aria-labelledby="providers-title">
        <div className={styles.sectionHeading}>
          <div><p className={styles.eyebrow}>India-first sequence</p><h2 id="providers-title">Providers under readiness review.</h2></div>
          <p>These cards communicate delivery order only. They are not connection buttons and do not imply a commercial or technical provider activation.</p>
        </div>
        <div className={styles.providerGrid}>
          {brokers.map((broker) => (
            <article key={broker.name}>
              <span className={styles.providerIndex}>{broker.sequence}</span>
              <div><span className={styles.stage}>{broker.stage}</span><h3>{broker.name}</h3><p>{broker.note}</p></div>
              <strong className={styles.notConnected}>Not connected</strong>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.capabilitySection} aria-labelledby="capabilities-title">
        <div>
          <p className={styles.eyebrow}>Capability matrix</p>
          <h2 id="capabilities-title">Paper access does not equal broker access.</h2>
          <p>Research and paper workflows can operate without a production broker session. A future connection will not silently enable live order submission.</p>
          <Link href="/security">Review trust &amp; account safety <span aria-hidden="true">→</span></Link>
        </div>
        <div className={styles.capabilityTable} role="table" aria-label="Current broker capabilities">
          <div className={styles.tableHeader} role="row"><span role="columnheader">Capability</span><span role="columnheader">Status</span><span role="columnheader">Meaning</span></div>
          {capabilities.map(([capability, status, meaning]) => (
            <div className={styles.tableRow} role="row" key={capability}>
              <strong role="cell">{capability}</strong><span role="cell" data-available={status === "Available"}>{status}</span><p role="cell">{meaning}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.sequence} aria-labelledby="sequence-title">
        <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>Activation discipline</p><h2 id="sequence-title">What must happen before a broker goes live.</h2></div></div>
        <ol>
          <li><span>01</span><strong>Login with your broker</strong><p>Authorize on the provider&apos;s own approval surface. Never a normal NIVEDGE password form.</p></li>
          <li><span>02</span><strong>Declare permissions</strong><p>Show exactly which accounts and capabilities the connection can access.</p></li>
          <li><span>03</span><strong>Verify lifecycle</strong><p>Test connect, expiry, reconnect and immediate revocation as separate states.</p></li>
          <li><span>04</span><strong>Confirm live orders</strong><p>Keep execution gated and require explicit review if live trading is ever authorized.</p></li>
        </ol>
      </section>
    </main>
  );
}
