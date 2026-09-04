import styles from "./trust-primitives.module.css";

export type ComplianceReviewState =
  | "not_started"
  | "pending"
  | "needs_information"
  | "approved"
  | "rejected"
  | "suspended";

export interface ComplianceStatusPanelProps {
  state: ComplianceReviewState;
  publicExplanation: string;
  blockingReasons?: readonly string[];
  sourceLabel?: string;
  reviewedAt?: string;
  nextAction?: string;
}

/**
 * This component deliberately accepts no internal-notes field. Sensitive review
 * notes belong on a separately authorized internal surface and cannot leak into
 * a public/status projection by prop reuse.
 */
export function ComplianceStatusPanel({
  state,
  publicExplanation,
  blockingReasons = [],
  sourceLabel,
  reviewedAt,
  nextAction
}: ComplianceStatusPanelProps) {
  return (
    <section className={styles.panel} aria-label="Compliance status">
      <div className={styles.head}>
        <div><p className={styles.eyebrow}>Compliance status</p><h3 className={styles.title}>Current review state</h3></div>
        <span className={styles.status}>{state.replaceAll("_", " ")}</span>
      </div>
      <p className={styles.message}>{publicExplanation}</p>
      {blockingReasons.length ? <ul className={styles.blockers}>{blockingReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul> : null}
      <div className={styles.grid}>
        <div className={styles.cell}><span className={styles.label}>Source</span><span className={styles.value}>{sourceLabel ?? "Not supplied"}</span></div>
        <div className={styles.cell}><span className={styles.label}>Reviewed at</span><span className={styles.value}>{reviewedAt ?? "Not reviewed"}</span></div>
      </div>
      {nextAction ? <div className={styles.nextAction}><strong>Next action:</strong> {nextAction}</div> : null}
    </section>
  );
}
