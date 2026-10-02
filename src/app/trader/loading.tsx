import styles from "./trader-workspace.module.css";

export default function TraderLoading() {
  return (
    <main id="main-content" className={styles.workspace}>
      <section
        className={styles.reliabilityState}
        aria-busy="true"
        aria-live="polite"
      >
        <p className={styles.eyebrow}>Trader workspace</p>
        <h1>Loading published setups and evidence context…</h1>
        <p>
          NIVEDGE is preparing the controlled trader view. No live order or
          broker action is performed while this page loads.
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
