import Link from "next/link";
import styles from "./evidence-primitives.module.css";

export interface MetricWithMethodologyProps {
  label: string;
  value: string | number | null;
  unit?: string;
  period?: string;
  source?: string;
  calculationVersion?: string;
  methodologyHref?: string;
  insufficientReason?: string;
}

export function MetricWithMethodology({
  label,
  value,
  unit,
  period,
  source,
  calculationVersion,
  methodologyHref,
  insufficientReason
}: MetricWithMethodologyProps) {
  const unavailable = value === null;

  return (
    <div className={styles.metric}>
      <div className={styles.metricLabel}>{label}</div>
      <div className={styles.metricValueRow}>
        <span className={styles.metricValue}>{unavailable ? "N/A" : value}</span>
        {!unavailable && unit ? <span className={styles.metricUnit}>{unit}</span> : null}
      </div>
      {unavailable ? (
        <p className={styles.metricNotice}>{insufficientReason ?? "Not enough data to show this number."}</p>
      ) : null}
      <div className={styles.metricMeta}>
        {period ? <span>Period: {period}</span> : null}
        {source ? <span>Source: {source}</span> : null}
        {calculationVersion ? <span>Calculation: {calculationVersion}</span> : null}
        {methodologyHref ? <Link className={styles.metricLink} href={methodologyHref}>How it is calculated</Link> : null}
      </div>
    </div>
  );
}
