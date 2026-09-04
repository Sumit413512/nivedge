import type { Metadata } from "next";

export const metadata: Metadata = { title: "Methodology" };

const stressors = [
  ["Execution delay", "Shift the assumed fill later to expose entry sensitivity and stale opportunities."],
  ["Slippage", "Move fills against the intended price to test execution fragility."],
  ["Costs", "Apply brokerage and statutory-cost assumptions instead of showing frictionless returns."],
  ["Position size", "Change notional exposure and, when data permits, examine concentration/liquidity effects."],
  ["Adverse fills", "Model stop gap-through and worse-than-expected exits."],
  ["Losing sequence", "Examine drawdown and capital pressure under unfavorable order sequencing."]
] as const;

export default function MethodologyPage() {
  return (
    <main id="main-content" className="page-frame content-page">
      <header className="content-hero">
        <p className="kicker">Methodology</p>
        <h1>Calculations need versions, inputs and limits.</h1>
        <p>Every material Nivedge metric is intended to be reproducible from a defined evidence set and a versioned methodology. Simulation is always labelled as simulation.</p>
      </header>

      <section className="method-grid" aria-label="Methodology principles">
        <article><span className="mini-label">Input</span><h2>Evidence set</h2><p>Which eligible broker events, opportunity versions and market inputs were included—and which were missing.</p></article>
        <article><span className="mini-label">Method</span><h2>Calculation version</h2><p>The exact rules used to compute a metric are versioned so historical values can be reproduced.</p></article>
        <article><span className="mini-label">Display</span><h2>Publication policy</h2><p>Computing a metric does not automatically make it eligible for public performance claims.</p></article>
      </section>

      <section className="content-section">
        <p className="kicker">Stress Lab</p>
        <h2>Test the assumptions most trading screenshots hide.</h2>
        <div className="stressor-grid">
          {stressors.map(([title, description]) => <article key={title}><h3>{title}</h3><p>{description}</p></article>)}
        </div>
      </section>

      <section className="definition-callout">
        <span>Publication rule</span>
        <p>No return, drawdown, win-rate or probability presentation should appear publicly until its evidence, methodology and compliance display state permit it.</p>
      </section>
    </main>
  );
}
