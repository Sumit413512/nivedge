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
    <section className={styles.panel} aria-label="Evidence coverage">
      <div className={styles.head}>
        <div><p className={styles.eyebrow}>Evidence coverage</p><h3 className={styles.title}>Observed records, not a quality score</h3></div>
        <span className={styles.status}>{noEligibleRecords ? "N/A" : `${percent}% covered`}</span>
      </div>
      <div className={styles.coverageBody}>
        <div className={styles.coverageNumbers}>
          <div><span className={styles.label}>Eligible records</span><span className={styles.number}>{coverage.eligibleRecords}</span></div>
          <div><span className={styles.label}>Evidenced records</span><span className={styles.number}>{coverage.evidencedRecords}</span></div>
          <div><span className={styles.label}>Window</span><span className={styles.value}>{coverage.windowStart} → {coverage.windowEnd}</span></div>
        </div>
        <div className={styles.coverageBar} role="img" aria-label={noEligibleRecords ? "Evidence coverage unavailable because no eligible records exist" : `${percent} percent of eligible records have evidence`}>
          <div className={styles.coverageFill} style={{ width: noEligibleRecords ? "0%" : `${percent}%` }} />
        </div>
        <p className={styles.coverageNote}>Coverage reports how much eligible source material is evidenced. Missing records are not converted into a positive metric.</p>
        {exclusions.length ? <ul className={styles.blockers}>{exclusions.map((item) => <li key={item}>{item}</li>)}</ul> : null}
        {methodologyHref ? <p className={styles.message}><a href={methodologyHref}>Coverage methodology</a></p> : null}
      </div>
    </section>
  );
}
