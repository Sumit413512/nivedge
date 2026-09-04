import type { Metadata } from "next";

export const metadata: Metadata = { title: "Verification" };

const layers = [
  ["01", "Source provenance", "The underlying record has an identifiable source and coverage window.", "Research artifacts, broker events, licensed market data or another documented source."],
  ["02", "Broker execution reconciled", "Eligible broker orders, trades and fills have been normalized and reconciled.", "This is execution provenance. It does not by itself mean SEBI or PaRRVA performance verification."],
  ["03", "Nivedge analytics computed", "A versioned method produced a metric from a defined evidence set.", "The calculation version, evidence window and coverage remain attached to the result."],
  ["04", "Regulatory performance verification", "A separate external/regulatory verification state exists where applicable and permitted.", "This layer is displayed independently from broker provenance and platform analytics."]
] as const;

export default function VerificationPage() {
  return (
    <main id="main-content" className="page-frame content-page">
      <header className="content-hero">
        <p className="kicker">Verification model</p>
        <h1>“Verified” should tell you exactly what was verified.</h1>
        <p>Nivedge uses distinct proof layers because a broker fill, a platform calculation and an external regulatory verification are not interchangeable.</p>
      </header>

      <section className="definition-callout" aria-label="Verification principle">
        <span>Core rule</span>
        <p>No lower evidence layer can inherit the language or visual treatment of a higher one.</p>
      </section>

      <div className="detail-list">
        {layers.map(([number, title, description, boundary]) => (
          <article key={number}>
            <span className="detail-number">{number}</span>
            <div><h2>{title}</h2><p>{description}</p></div>
            <div className="boundary-note"><span>Boundary</span><p>{boundary}</p></div>
          </article>
        ))}
      </div>

      <section className="content-section">
        <p className="kicker">Coverage matters</p>
        <h2>A verified sample is not automatically a verified history.</h2>
        <p className="body-copy">Nivedge is designed to show eligible-record count, evidenced-record count, coverage ratio and time window. If evidence starts late or contains gaps, the interface should expose that limitation rather than interpolate a stronger track record.</p>
      </section>
    </main>
  );
}
