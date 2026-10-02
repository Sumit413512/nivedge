"use client";

import styles from "./trader-workspace.module.css";

export default function TraderError({
  reset
}: {
  readonly reset: () => void;
}) {
  return (
    <main id="main-content" className={styles.workspace}>
      <section
        className={styles.reliabilityState}
        role="alert"
        aria-labelledby="trader-error-title"
      >
        <p className={styles.eyebrow}>Trader workspace unavailable</p>
        <h1 id="trader-error-title">
          Published trader data could not be loaded safely.
        </h1>
        <p>
          No order has been created or sent. Existing broker or paper state is
          not changed by this error. You can retry the controlled read view.
        </p>
        <button
          className={styles.retryButton}
          type="button"
          onClick={reset}
        >
          Retry trader workspace
        </button>
      </section>
    </main>
  );
}
