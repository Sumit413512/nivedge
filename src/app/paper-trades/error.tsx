"use client";

import styles from "./paper-trade-route-state.module.css";

export default function PaperTradesError({
  reset
}: {
  readonly reset: () => void;
}) {
  return (
    <main id="main-content" className={styles.shell}>
      <section className={styles.card} role="alert" aria-labelledby="paper-trades-error-title">
        <p className={styles.eyebrow}>Paper Trading</p>
        <h1 id="paper-trades-error-title">Paper Trades could not be loaded.</h1>
        <p>
          No paper trade, simulated position or broker order was changed. Try loading the page again.
        </p>
        <div className={styles.boundary}>
          <strong>PAPER / SIMULATED — NO BROKER EXECUTION</strong>
          <span>An unexpected page error never turns into a broker action.</span>
        </div>
        <div className={styles.actions}>
          <button className={styles.retry} type="button" onClick={reset}>
            Try again
          </button>
        </div>
      </section>
    </main>
  );
}
