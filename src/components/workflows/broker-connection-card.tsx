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
        <div><p className={styles.eyebrow}>Broker</p><h3 className={styles.title}>{providerName}</h3></div>
        <span className={styles.value}>{connection.status.replaceAll("_", " ")}</span>
      </div>
      <div className={styles.grid}>
        <div className={styles.cell}><span className={styles.label}>Account</span><span className={styles.value}>{maskedAccountLabel}</span></div>
        <div className={styles.cell}><span className={styles.label}>Last sync</span><span className={styles.value}>{connection.lastSuccessfulSyncAt ?? "No successful sync yet"}</span></div>
      </div>
      <div className={styles.capabilities} aria-label="Available broker features">
        {connection.capabilities.length ? connection.capabilities.map((capability) => <span className={styles.capability} key={capability}>{capability.replaceAll("_", " ")}</span>) : <span className={styles.value}>No broker features available yet</span>}
      </div>
      {connection.requiresReauthorization ? <p className={styles.notice}>Reconnect your broker to continue using protected broker features.</p> : null}
    </section>
  );
}
