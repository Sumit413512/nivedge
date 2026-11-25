import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Trust & Account Safety", description:"Understand NIVEDGE's current operating boundaries, evidence and account protections." };

const boundaries = [
  {label:"Market data",status:"Not connected",detail:"Approved live feeds are not enabled. Missing prices are not replaced by fabricated quotes."},
  {label:"Broker accounts",status:"Integration disabled",detail:"No live account access or broker credentials are requested in the current release."},
  {label:"Execution",status:"Paper-first",detail:"Paper plans and simulated outcomes are separate from real orders and real fills."},
  {label:"Evidence",status:"Source-limited",detail:"A reviewed snapshot fingerprint proves consistency of inputs, not broker authentication or independently verified returns."},
] as const;

export default function SecurityPage() {
  return (
    <main id="main-content" className="page-frame content-page">
      <header className="content-hero">
        <p className="kicker">Trust &amp; Account Safety</p>
        <h1>Know what the system can verify.</h1>
        <p>NIVEDGE separates research, reviewed evidence, paper scenarios and broker execution. Access is enabled only when the required controls and permissions are in place.</p>
      </header>
      <section className="definition-callout" aria-label="Current operating boundary">
        <span>Development · safe mode</span>
        <p>Live market feeds, broker connections and real orders are disabled. These are configured release boundaries, not a real-time service health report.</p>
      </section>
      <section aria-label="Data and execution boundaries" className="security-sequence">
        {boundaries.map((item,index)=><div key={item.label}><span>{String(index+1).padStart(2,"0")}</span><h2>{item.label}<br/><small>{item.status}</small></h2><p>{item.detail}</p></div>)}
      </section>
      <section className="content-section two-column-copy">
        <div><p className="kicker">Account protection</p><h2>Access is scoped to your identity.</h2></div>
        <div className="body-copy">
          <p>Private development data is checked against the signed-in account. Sensitive broker operations are designed around recent multi-factor authentication, short-lived authorization and restricted database access.</p>
          <p>Future approved connections will use the broker's own authorization flow. NIVEDGE does not ask you to enter your broker password on a normal NIVEDGE screen.</p>
          <p>Broker credential encryption and recovery have been tested with synthetic data. Hosted credential provisioning and real provider authorization are not active.</p>
        </div>
      </section>
      <section className="content-section two-column-copy">
        <div><p className="kicker">Execution discipline</p><h2>Uncertain does not mean failed.</h2></div>
        <div className="body-copy">
          <p>The internal execution rehearsal reserves each confirmed intent once. When an outcome is unknown, it must be reconciled before any further action; it is not automatically resubmitted.</p>
          <p>Paper-trading outcomes are hypothetical. They are not live broker records, verified investment performance or promises of returns.</p>
          <p><Link href="/paper-trades">Explore paper trading</Link> · <Link href="/trader">Explore the trader workspace</Link></p>
        </div>
      </section>
    </main>
  );
}
