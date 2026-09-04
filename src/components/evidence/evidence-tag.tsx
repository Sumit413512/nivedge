import styles from "./evidence-primitives.module.css";

export const evidenceKinds = [
  "broker",
  "regulatory",
  "paper",
  "simulation",
  "insufficient"
] as const;

export type EvidenceTagKind = (typeof evidenceKinds)[number];

const labels: Record<EvidenceTagKind, string> = {
  broker: "Broker reconciled",
  regulatory: "Regulatory verification",
  paper: "Paper evidence",
  simulation: "Simulation / backtest",
  insufficient: "Insufficient evidence"
};

export interface EvidenceTagProps {
  kind: EvidenceTagKind;
  freshness?: string;
  source?: string;
}

export function EvidenceTag({ kind, freshness, source }: EvidenceTagProps) {
  const metadata = [source, freshness].filter(Boolean).join(" · ");

  return (
    <span className={styles.tag} data-kind={kind}>
      <span className={styles.marker} aria-hidden="true" />
      <span>{labels[kind]}</span>
      {metadata ? <span className={styles.tagMeta}>— {metadata}</span> : null}
    </span>
  );
}
