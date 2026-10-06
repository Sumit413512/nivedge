import styles from "./paper-trade-route-state.module.css";

export default function PaperTradesLoading() {
  return (
    <main id="main-content" className={styles.shell}>
      <section className={styles.card} aria-live="polite" aria-busy="true">
        <p className={styles.eyebrow}>Paper Trading</p>
        <h1>Loading Paper Trades…</h1>
        <p>
          NIVEDGE is checking your saved paper-trade view. No broker order can be placed while this page loads.
        </p>
        <div className={styles.boundary} role="status">
          <strong>PAPER / SIMULATED — NO BROKER EXECUTION</strong>
          <span>Paper trading stays separate from live broker execution.</span>
        </div>
      </section>
    </main>
  );
}
