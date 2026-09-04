import type { BrokerConnectionSummary } from "@/domain/broker";
import styles from "./workflow-primitives.module.css";

export interface BrokerConnectionCardProps {
  connection: BrokerConnectionSummary;
  providerName: string;
  maskedAccountLabel: string;
}

export function BrokerConnectionCard({ connection, providerName, maskedAccountLabel }: BrokerConnectionCardProps) {
  return (
    <section className={styles.panel} aria-label={`${providerName} broker connection`}>
      <div className={styles.panelHead}>
        <div><p className={styles.eyebrow}>Broker connection</p><h3 className={styles.title}>{providerName}</h3></div>
        <span className={styles.value}>{connection.status.replaceAll("_", " ")}</span>
      </div>
      <div className={styles.grid}>
        <div className={styles.cell}><span className={styles.label}>Account</span><span className={styles.value}>{maskedAccountLabel}</span></div>
        <div className={styles.cell}><span className={styles.label}>Last successful sync</span><span className={styles.value}>{connection.lastSuccessfulSyncAt ?? "No successful sync recorded"}</span></div>
      </div>
      <div className={styles.capabilities} aria-label="Broker capabilities">
        {connection.capabilities.length ? connection.capabilities.map((capability) => <span className={styles.capability} key={capability}>{capability.replaceAll("_", " ")}</span>) : <span className={styles.value}>No capabilities confirmed</span>}
      </div>
      {connection.requiresReauthorization ? <p className={styles.notice}>Broker authorization must be renewed before protected broker operations continue.</p> : null}
    </section>
  );
}
