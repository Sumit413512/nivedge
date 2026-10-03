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
        <p className={styles.eyebrow}>Trade view unavailable</p>
        <h1 id="trader-error-title">Trade data could not be loaded.</h1>
        <p>
          No order was placed and no paper position was changed. Try loading the page again.
        </p>
        <button
          className={styles.retryButton}
          type="button"
          onClick={reset}
        >
          Try again
        </button>
      </section>
    </main>
  );
}
