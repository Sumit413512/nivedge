import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Brokers",
  description:
    "Connect supported brokers to NIVEDGE while keeping paper and live trading separate."
};

const brokers = [
  {
    name: "Zerodha",
    priority: "First",
    status: "Not connected",
    note: "Planned as the first broker connection for account and trading features."
  },
  {
    name: "Upstox",
    priority: "Next",
    status: "Not connected",
    note: "Planned after the first broker connection flow is fully tested."
  },
  {
    name: "Dhan",
    priority: "Next",
    status: "Not connected",
    note: "Planned for Indian options and trading workflows after connection checks are ready."
  }
] as const;

export default function BrokersPage() {
  return (
    <main id="main-content" className="content-page page-frame">
      <section className="content-hero compact-hero" aria-labelledby="brokers-title">
        <p className="kicker">Connect Broker</p>
        <h1 id="brokers-title">Connect your broker. Keep every live order under your control.</h1>
        <p>
          Connecting a broker does not automatically start live trading.
          You can stay in paper mode and turn on supported live features only when they are ready.
        </p>
        <div className="hero-actions">
          <Link className="primary-link" href="/trader">
            Continue Paper Trading <span aria-hidden="true">→</span>
          </Link>
          <Link className="text-link" href="/security">Account Safety</Link>
        </div>
      </section>

      <section className="definition-callout" aria-label="Broker connection status">
        <span>Right now</span>
        <p>
          Broker login is not active yet. NIVEDGE will enable it only after secure login,
          reconnect and disconnect flows are fully tested.
        </p>
      </section>

      <section className="content-section" aria-labelledby="supported-title">
        <p className="kicker">Indian brokers</p>
        <h2 id="supported-title">Broker connections we are building first.</h2>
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
        <p className="kicker">How connection will work</p>
        <h2 id="connection-flow-title">Five simple steps.</h2>
        <div className="security-sequence">
          <div>
            <span>01</span>
            <h2>Choose your broker</h2>
            <p>Select Zerodha, Upstox, Dhan or another supported broker.</p>
          </div>
          <div>
            <span>02</span>
            <h2>Login with your broker</h2>
            <p>Use the broker&apos;s own login or approval page. Do not enter broker passwords into a normal NIVEDGE form.</p>
          </div>
          <div>
            <span>03</span>
            <h2>Check connection</h2>
            <p>See whether the broker is connected and which features are available.</p>
          </div>
          <div>
            <span>04</span>
            <h2>Keep paper trading</h2>
            <p>Paper trading stays available even when a broker is not connected.</p>
          </div>
          <div>
            <span>05</span>
            <h2>Confirm live orders</h2>
            <p>Every future live order still needs a separate review and your confirmation.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
