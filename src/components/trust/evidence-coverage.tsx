import type { EvidenceCoverage as EvidenceCoverageModel } from "@/domain/evidence";
import styles from "./trust-primitives.module.css";

export interface EvidenceCoverageProps {
  coverage: EvidenceCoverageModel;
  exclusions?: readonly string[];
  methodologyHref?: string;
}

function boundedRatio(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function EvidenceCoverage({ coverage, exclusions = [], methodologyHref }: EvidenceCoverageProps) {
  const ratio = boundedRatio(coverage.coverageRatio);
  const percent = Math.round(ratio * 1000) / 10;
  const noEligibleRecords = coverage.eligibleRecords <= 0;

  return (
    <section className={styles.panel} aria-label="Record coverage">
      <div className={styles.head}>
        <div><p className={styles.eyebrow}>Record coverage</p><h3 className={styles.title}>How much history is available</h3></div>
        <span className={styles.status}>{noEligibleRecords ? "N/A" : `${percent}% available`}</span>
      </div>
      <div className={styles.coverageBody}>
        <div className={styles.coverageNumbers}>
          <div><span className={styles.label}>Total records</span><span className={styles.number}>{coverage.eligibleRecords}</span></div>
          <div><span className={styles.label}>Available records</span><span className={styles.number}>{coverage.evidencedRecords}</span></div>
          <div><span className={styles.label}>Period</span><span className={styles.value}>{coverage.windowStart} → {coverage.windowEnd}</span></div>
        </div>
        <div className={styles.coverageBar} role="img" aria-label={noEligibleRecords ? "Record coverage unavailable because no records exist" : `${percent} percent of records are available`}>
          <div className={styles.coverageFill} style={{ width: noEligibleRecords ? "0%" : `${percent}%` }} />
        </div>
        <p className={styles.coverageNote}>This shows how much of the available history has source records. Missing records are shown as missing, not counted as positive results.</p>
        {exclusions.length ? <ul className={styles.blockers}>{exclusions.map((item) => <li key={item}>{item}</li>)}</ul> : null}
        {methodologyHref ? <p className={styles.message}><a href={methodologyHref}>How this is calculated</a></p> : null}
      </div>
    </section>
  );
}
