export default function PaperTradesLoading() {
  return (
    <main id="main-content" className="page-frame content-page">
      <section
        className="content-hero compact-hero"
        aria-busy="true"
        aria-live="polite"
      >
        <p className="kicker">Paper Trades</p>
        <h1>Loading your Paper Trades…</h1>
        <p>
          NIVEDGE is loading the paper-trading view. No simulated trade or
          broker order is placed while this page loads.
        </p>
        <p className="hero-guardrail">
          PAPER / SIMULATED — NO BROKER EXECUTION
        </p>
      </section>
    </main>
  );
}
