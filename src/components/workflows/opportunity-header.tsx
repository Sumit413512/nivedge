import type { OpportunityStatus } from "@/domain/opportunity";
import { EvidenceTag, type EvidenceTagKind } from "@/components/evidence";
import styles from "./workflow-primitives.module.css";

export interface OpportunityHeaderProps {
  expertName: string;
  instrumentLabel: string;
  market: string;
  direction: "long" | "short" | "neutral";
  versionNumber: number;
  status: OpportunityStatus;
  publishedAt?: string;
  validUntil?: string;
  evidenceKind: EvidenceTagKind;
  evidenceFreshness?: string;
  disclosures?: readonly string[];
}

export function OpportunityHeader(props: OpportunityHeaderProps) {
  return (
    <section className={styles.panel} aria-label="Opportunity identity and version">
      <div className={styles.panelHead}>
        <div>
          <p className={styles.eyebrow}>Opportunity · immutable version {props.versionNumber}</p>
          <h2 className={styles.title}>{props.instrumentLabel} · {props.direction.toUpperCase()}</h2>
        </div>
        <EvidenceTag kind={props.evidenceKind} freshness={props.evidenceFreshness} />
      </div>
      <div className={styles.grid}>
        <div className={styles.cell}><span className={styles.label}>Expert / research entity</span><span className={styles.value}>{props.expertName}</span></div>
        <div className={styles.cell}><span className={styles.label}>Market</span><span className={styles.value}>{props.market}</span></div>
        <div className={styles.cell}><span className={styles.label}>Lifecycle state</span><span className={styles.value}>{props.status}</span></div>
        <div className={styles.cell}><span className={styles.label}>Published</span><span className={styles.value}>{props.publishedAt ?? "Not published"}</span></div>
        <div className={styles.cell}><span className={styles.label}>Valid until</span><span className={styles.value}>{props.validUntil ?? "No validity timestamp supplied"}</span></div>
        <div className={styles.cell}><span className={styles.label}>Version</span><span className={styles.value}>v{props.versionNumber}</span></div>
      </div>
      {props.disclosures?.length ? <ul className={styles.disclosures}>{props.disclosures.map((item) => <li key={item}>{item}</li>)}</ul> : null}
    </section>
  );
}
