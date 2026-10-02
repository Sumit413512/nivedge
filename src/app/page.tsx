import Link from "next/link";

const flow = [
  ["01", "Discover", "Start with regulated expert identity, research context and evidence state—not a screenshot leaderboard."],
  ["02", "Verify", "Inspect what came from broker executions, what Nivedge calculated and what has separate regulatory verification."],
  ["03", "Stress", "Change slippage, delay, costs, sizing and adverse-fill assumptions before following an opportunity."],
  ["04", "Paper-follow", "Observe a documented simulated fill path without putting capital at risk."],
  ["05", "Confirm", "If an opportunity remains eligible, review the exact broker order and explicitly confirm it through your own account."]
] as const;

export default function HomePage() {
  return (
    <main id="main-content">
      <section className="home-hero page-frame" aria-labelledby="page-title">
        <div className="hero-copy">
          <p className="kicker">Broker-connected trading intelligence</p>
          <h1 id="page-title">Inspect the evidence, risk and execution context behind each opportunity.</h1>
          <p className="hero-lede">Nivedge connects research, broker execution evidence and stress testing so traders can judge an opportunity before they choose to act through their own broker account.</p>
          <div className="hero-actions">
            <Link className="primary-link" href="/trader">Open trader workspace <span aria-hidden="true">→</span></Link>
            <Link className="text-link" href="/verification">See the verification model</Link>
            <Link className="text-link" href="/methodology">Read methodology</Link>
          </div>
          <p className="hero-guardrail">No custody. No discretionary auto-follow in MVP. Live orders require explicit user confirmation.</p>
        </div>

        <aside className="evidence-console" aria-label="Nivedge evidence chain preview">
          <div className="console-topline"><span>Evidence chain</span><span>Designed trace</span></div>
          <div className="console-title">One opportunity. Four distinct proof layers.</div>
          <ol className="console-steps">
            <li><span className="step-index">A</span><div><strong>Research version</strong><small>Timestamped thesis, risk and disclosures</small></div><span className="state-tag">Source</span></li>
            <li><span className="step-index">B</span><div><strong>Broker execution</strong><small>Orders, trades and fills reconciled</small></div><span className="state-tag">Evidence</span></li>
            <li><span className="step-index">C</span><div><strong>Nivedge analytics</strong><small>Versioned calculations and coverage</small></div><span className="state-tag">Computed</span></li>
            <li><span className="step-index">D</span><div><strong>Regulatory verification</strong><small>Separate external status where applicable</small></div><span className="state-tag">External</span></li>
          </ol>
          <div className="console-foot">Broker-derived evidence is never presented as regulatory performance verification.</div>
        </aside>
      </section>

      <section className="principles-band">
        <div className="page-frame principles-grid">
          <article><span className="mini-label">01 / Provenance</span><h2>Broker evidence, not screenshots.</h2><p>Track what actually reached a broker and what actually filled. Missing evidence stays missing rather than being silently inferred.</p></article>
          <article><span className="mini-label">02 / Reality</span><h2>Stress before follow.</h2><p>See how timing, slippage, costs and sizing change an opportunity before moving from research to paper or live execution.</p></article>
          <article><span className="mini-label">03 / Control</span><h2>Your broker. Your confirmation.</h2><p>Nivedge is designed as a decision and evidence layer. Trading funds and securities stay with the user&apos;s broker.</p></article>
        </div>
      </section>

      <section className="section-block page-frame" aria-labelledby="flow-title">
        <div className="section-heading">
          <p className="kicker">The decision path</p>
          <h2 id="flow-title">A trade should become more inspectable as it gets closer to execution.</h2>
        </div>
        <ol className="flow-list">
          {flow.map(([number, title, description]) => (
            <li key={number}>
              <span className="flow-number">{number}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="verification-section page-frame" aria-labelledby="verification-title">
        <div className="verification-intro">
          <p className="kicker">Verification is not one badge</p>
          <h2 id="verification-title">Every claim needs a provenance layer.</h2>
          <p>Nivedge separates source evidence, broker reconciliation, platform analytics and external regulatory verification. Each answers a different question.</p>
          <Link className="text-link" href="/verification">Understand every layer →</Link>
        </div>
        <div className="layer-stack" role="list" aria-label="Verification layers">
          <div role="listitem"><span>01</span><strong>Source provenance</strong><small>Where did the underlying record come from?</small></div>
          <div role="listitem"><span>02</span><strong>Broker reconciled</strong><small>Does eligible order/trade/fill evidence match?</small></div>
          <div role="listitem"><span>03</span><strong>Nivedge computed</strong><small>Which methodology and evidence set produced the metric?</small></div>
          <div role="listitem"><span>04</span><strong>Regulatory verification</strong><small>Is a separate permitted external verification present?</small></div>
        </div>
      </section>

      <section className="compliance-strip">
        <div className="page-frame compliance-inner">
          <p className="kicker">India-first by architecture</p>
          <p className="compliance-copy">Expert identity, research versioning, disclosure state, performance-claim eligibility and user-confirmed execution are treated as product primitives—not legal text added after the interface is built.</p>
        </div>
      </section>
    </main>
  );
}
