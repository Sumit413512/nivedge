import { useId } from "react";
import styles from "./evidence-primitives.module.css";

export interface RiskBlockProps {
  title?: string;
  risks: readonly string[];
  invalidation?: string;
  staleWarning?: string;
  scenarioLabel?: "live-context" | "simulated-scenario";
}

export function RiskBlock({
  title = "Risk context",
  risks,
  invalidation,
  staleWarning,
  scenarioLabel = "live-context"
}: RiskBlockProps) {
  const headingId = useId();

  return (
    <section className={styles.riskBlock} aria-labelledby={headingId}>
      <div className={styles.riskHead}>
        <h3 id={headingId}>{title}</h3>
        <span className={styles.riskLabel}>
          {scenarioLabel === "simulated-scenario" ? "Simulated scenario" : "Review before action"}
        </span>
      </div>
      <div className={styles.riskBody}>
        {risks.length ? (
          <ul className={styles.riskList}>{risks.map((risk) => <li key={risk}>{risk}</li>)}</ul>
        ) : (
          <p className={styles.riskNote}>No risk assumptions have been supplied for this view.</p>
        )}
        {invalidation ? <p className={styles.riskNote}><strong>Invalidation:</strong> {invalidation}</p> : null}
        {staleWarning ? <p className={`${styles.riskNote} ${styles.riskWarning}`}><strong>Freshness warning:</strong> {staleWarning}</p> : null}
      </div>
    </section>
  );
}
