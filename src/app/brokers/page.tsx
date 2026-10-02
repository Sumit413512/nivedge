import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Brokers",
  description:
    "Manage supported broker connections for NIVEDGE. Connecting a broker does not enable live trading by itself."
};

const brokers = [
  {
    name: "Zerodha",
    priority: "Priority 1",
    status: "Not connected",
    note: "Connection UX planned around a server-side authorization flow and capability checks."
  },
  {
    name: "Upstox",
    priority: "Priority 2",
    status: "Not connected",
    note: "Connection UX planned with server-side token handling and explicit account capability state."
  },
  {
    name: "Dhan",
    priority: "Priority 3",
    status: "Not connected",
    note: "Connection UX planned around reviewed DhanHQ account and execution capability contracts."
  }
] as const;

export default function BrokersPage() {
  return (
    <main id="main-content" className="content-page page-frame">
      <section className="content-hero compact-hero" aria-labelledby="brokers-title">
        <p className="kicker">Broker connections</p>
        <h1 id="brokers-title">Connect your broker without mixing connection status with trading permission.</h1>
        <p>
          A broker can be connected for account and market workflows without
          silently enabling live orders. Live execution will remain a separate,
          explicit flow with fresh checks and user confirmation.
        </p>
        <div className="hero-actions">
          <Link className="primary-link" href="/trader">
            Continue in paper mode <span aria-hidden="true">→</span>
          </Link>
          <Link className="text-link" href="/security">Security model</Link>
        </div>
      </section>

      <section className="definition-callout" aria-label="Broker connection status">
        <span>Current status</span>
        <p>
          The connection screen is now part of the product shell, but credential
          collection is intentionally disabled until the server-side auth,
          encrypted-secret storage and reconnect/revocation paths are fully wired.
        </p>
      </section>

      <section className="content-section" aria-labelledby="supported-title">
        <p className="kicker">Indian brokers</p>
        <h2 id="supported-title">First connection targets.</h2>
        <div className="method-grid">
          {brokers.map((broker) => (
            <article key={broker.name}>
              <span className="mini-label">{broker.priority}</span>
              <h2>{broker.name}</h2>
              <p><strong>{broker.status}</strong></p>
              <p>{broker.note}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="content-section" aria-labelledby="connection-flow-title">
        <p className="kicker">Connection flow</p>
        <h2 id="connection-flow-title">What happens when broker connection goes live.</h2>
        <div className="security-sequence">
          <div>
            <span>01</span>
            <h2>Choose broker</h2>
            <p>Select a supported provider and see exactly which account capabilities NIVEDGE is requesting.</p>
          </div>
          <div>
            <span>02</span>
            <h2>Authorize with broker</h2>
            <p>Authentication and token exchange happen through the supported server-side provider flow. Secrets are never typed into normal trader UI fields.</p>
          </div>
          <div>
            <span>03</span>
            <h2>Connection check</h2>
            <p>NIVEDGE records the connection state, supported capabilities and last successful sync without claiming that orders are enabled.</p>
          </div>
          <div>
            <span>04</span>
            <h2>Paper remains available</h2>
            <p>You can keep using paper workflows even if the broker disconnects or live trading is unavailable.</p>
          </div>
          <div>
            <span>05</span>
            <h2>Live review stays separate</h2>
            <p>Any future live order still requires the order-specific checks, review and explicit confirmation path.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
