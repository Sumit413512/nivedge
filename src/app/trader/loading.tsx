import styles from "./trader-workspace.module.css";

export default function TraderLoading() {
  return (
    <main id="main-content" className={styles.workspace}>
      <section
        className={styles.reliabilityState}
        aria-busy="true"
        aria-live="polite"
      >
        <p className={styles.eyebrow}>Trade</p>
        <h1>Loading trade setups…</h1>
        <p>
          NIVEDGE is loading your trading view. No live order is placed while this page loads.
        </p>
        <div className={styles.loadingGrid} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </section>
    </main>
  );
}
