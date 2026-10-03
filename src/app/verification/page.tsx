import type { Metadata } from "next";

export const metadata: Metadata = { title: "How We Check" };

const layers = [
  ["01", "Source record", "We show where the record came from and the time period it covers.", "This can be broker data, market data, research records or another named source."],
  ["02", "Broker trade record", "When broker orders or fills are available, they are matched to the broker record.", "A broker record shows what was executed. It does not automatically prove long-term performance."],
  ["03", "NIVEDGE calculation", "Any number shown by NIVEDGE is calculated using a saved set of rules.", "The data period and calculation version stay attached to the result."],
  ["04", "External check", "Where an outside or regulatory check applies, it is shown separately.", "External checks are never mixed with broker records or NIVEDGE calculations."]
] as const;

export default function VerificationPage() {
  return (
    <main id="main-content" className="page-frame content-page">
      <header className="content-hero">
        <p className="kicker">How We Check</p>
        <h1>Know where every important number comes from.</h1>
        <p>
          NIVEDGE keeps source records, broker trade records, platform calculations
          and outside checks separate so you can understand what you are actually seeing.
        </p>
      </header>

      <section className="definition-callout" aria-label="Checking rule">
        <span>Simple rule</span>
        <p>A stronger label is shown only when the required records are actually available.</p>
      </section>

      <div className="detail-list">
        {layers.map(([number, title, description, boundary]) => (
          <article key={number}>
            <span className="detail-number">{number}</span>
            <div><h2>{title}</h2><p>{description}</p></div>
            <div className="boundary-note"><span>Important</span><p>{boundary}</p></div>
          </article>
        ))}
      </div>

      <section className="content-section">
        <p className="kicker">Missing data stays missing</p>
        <h2>A small sample is not shown as a full track record.</h2>
        <p className="body-copy">
          NIVEDGE shows how many records are available and which time period they cover.
          If history starts late or has gaps, those gaps stay visible instead of being hidden.
        </p>
      </section>
    </main>
  );
}
