"use client";

export default function PaperTradesError({
  reset
}: {
  readonly reset: () => void;
}) {
  return (
    <main id="main-content" className="page-frame content-page">
      <section
        className="content-hero compact-hero"
        role="alert"
        aria-labelledby="paper-trades-error-title"
      >
        <p className="kicker">Paper Trades unavailable</p>
        <h1 id="paper-trades-error-title">
          Your Paper Trades could not be loaded.
        </h1>
        <p>
          No paper trade, simulated position or broker order was changed. Try
          loading this page again.
        </p>
        <div className="hero-actions">
          <button className="action-button" type="button" onClick={reset}>
            Try again
          </button>
        </div>
        <p className="hero-guardrail">
          PAPER / SIMULATED — NO BROKER EXECUTION
        </p>
      </section>
    </main>
  );
}
