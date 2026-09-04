import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Experts" };

export default function ExpertsPage() {
  return (
    <main id="main-content" className="page-frame content-page">
      <header className="content-hero compact-hero">
        <p className="kicker">Expert marketplace</p>
        <h1>No placeholder experts. No fabricated track records.</h1>
        <p>The public directory will populate only after regulatory identity, publication permissions, evidence coverage and compliant performance-display controls are operational.</p>
      </header>

      <section className="empty-ledger" aria-labelledby="empty-title">
        <div className="empty-ledger-head"><span>Directory state</span><span>Controlled empty state</span></div>
        <div className="empty-ledger-body">
          <span className="empty-index">00</span>
          <div><h2 id="empty-title">Expert onboarding has not opened.</h2><p>Nivedge will not seed this page with fictional experts, simulated returns or unverified performance claims.</p></div>
        </div>
        <div className="empty-ledger-foot"><Link href="/verification">See how expert evidence will be represented →</Link></div>
      </section>
    </main>
  );
}
