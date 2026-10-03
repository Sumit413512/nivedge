import type { Metadata } from "next";

export const metadata: Metadata = { title: "Account Safety" };

export default function SecurityPage() {
  return (
    <main id="main-content" className="page-frame content-page">
      <header className="content-hero">
        <p className="kicker">Account Safety</p>
        <h1>Your broker stays in control of your trading account.</h1>
        <p>
          NIVEDGE is designed to connect through supported broker login flows.
          It does not ask you to type your broker password into a normal NIVEDGE screen.
        </p>
      </header>

      <section className="security-sequence" aria-label="Broker connection safety">
        <div><span>01</span><h2>Login with your broker</h2><p>When supported, you sign in on the broker&apos;s own login or approval screen.</p></div>
        <div><span>02</span><h2>Secure connection</h2><p>Your broker connection details are kept securely and are not shown in the app.</p></div>
        <div><span>03</span><h2>Only required access</h2><p>NIVEDGE tracks what the connection can do, such as read positions, get market data or place orders.</p></div>
        <div><span>04</span><h2>Confirm every live order</h2><p>A live order requires a fresh review and your confirmation before anything is sent to the broker.</p></div>
      </section>

      <section className="content-section two-column-copy">
        <div><p className="kicker">What you can see</p><h2>See connection status without seeing private connection details.</h2></div>
        <div className="body-copy">
          <p>You may see broker name, connection status, available features and last sync time.</p>
          <p>Your private broker connection details are stored securely and are not shown on normal NIVEDGE screens.</p>
        </div>
      </section>

      <section className="definition-callout">
        <span>Current status</span>
        <p>Broker connections and live trading are not active yet. The current product remains paper-first until supported broker flows are fully tested.</p>
      </section>
    </main>
  );
}
