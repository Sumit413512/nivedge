import type { Metadata } from "next";

export const metadata: Metadata = { title: "Security" };

export default function SecurityPage() {
  return (
    <main id="main-content" className="page-frame content-page">
      <header className="content-hero">
        <p className="kicker">Security architecture</p>
        <h1>Your broker remains the system of record.</h1>
        <p>Nivedge is designed to connect to broker APIs without collecting broker passwords or taking custody of trading funds and securities.</p>
      </header>

      <section className="security-sequence" aria-label="Broker connection security flow">
        <div><span>01</span><h2>Broker-owned authentication</h2><p>Authorization begins on the broker&apos;s own login/authorization surface where the broker supports that model.</p></div>
        <div><span>02</span><h2>Server-only token exchange</h2><p>Authorization codes and usable broker tokens stay behind the server boundary and are excluded from browser storage and logs.</p></div>
        <div><span>03</span><h2>Capability-limited connection</h2><p>The application tracks exactly which broker capabilities are available: read evidence, positions, market data or order placement.</p></div>
        <div><span>04</span><h2>Explicit live confirmation</h2><p>MVP order placement requires a fresh user confirmation bound to the exact immutable order draft/version.</p></div>
      </section>

      <section className="content-section two-column-copy">
        <div><p className="kicker">What the browser can see</p><h2>Connection state, not credentials.</h2></div>
        <div className="body-copy"><p>Client interfaces may receive broker name, connection status, supported capabilities and last-sync state. They do not receive reusable access or refresh tokens.</p><p>Raw provider callbacks and connector secrets belong in restricted server-only storage, separate from normalized user-facing evidence.</p></div>
      </section>

      <section className="definition-callout">
        <span>Current boundary</span>
        <p>Production broker agreements, exact token lifecycles, MFA/step-up policy and market-data entitlements are still being finalized. The preview does not imply an active production broker partnership.</p>
      </section>
    </main>
  );
}
