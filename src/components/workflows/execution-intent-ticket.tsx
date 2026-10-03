import type { ExecutionIntent } from "@/domain/execution";
import { BrokerOrderStatus, RiskBlock } from "@/components/evidence";
import styles from "./workflow-primitives.module.css";

export interface ExecutionIntentTicketProps {
  intent: ExecutionIntent;
  brokerName: string;
  maskedAccountLabel: string;
  opportunityVersionLabel: string;
  opportunityFreshness?: string;
  estimatedCosts?: string;
  marginEstimate?: string;
  riskWarnings: readonly string[];
}

export function ExecutionIntentTicket({
  intent,
  brokerName,
  maskedAccountLabel,
  opportunityVersionLabel,
  opportunityFreshness,
  estimatedCosts,
  marginEstimate,
  riskWarnings
}: ExecutionIntentTicketProps) {
  const draft = intent.orderDraft;

  return (
    <section className={styles.panel} aria-label="Live order review">
      <div className={styles.panelHead}>
        <div><p className={styles.eyebrow}>Review live order · nothing sent yet</p><h3 className={styles.title}>{draft.instrument.market}:{draft.instrument.symbol}</h3></div>
        <BrokerOrderStatus status={intent.status} />
      </div>
      <div className={styles.grid}>
        <div className={styles.cell}><span className={styles.label}>Broker</span><span className={styles.value}>{brokerName}</span></div>
        <div className={styles.cell}><span className={styles.label}>Account</span><span className={styles.value}>{maskedAccountLabel}</span></div>
        <div className={styles.cell}><span className={styles.label}>Trade idea version</span><span className={styles.value}>{opportunityVersionLabel}</span></div>
        <div className={styles.cell}><span className={styles.label}>Buy / Sell · Qty</span><span className={styles.value}>{draft.side.toUpperCase()} · {draft.quantity}</span></div>
        <div className={styles.cell}><span className={styles.label}>Order type</span><span className={styles.value}>{draft.orderType.replaceAll("_", " ")} · {draft.productType} · {draft.validity.toUpperCase()}</span></div>
        <div className={styles.cell}><span className={styles.label}>Price</span><span className={styles.value}>{draft.limitPrice != null ? `Limit ${draft.limitPrice}` : "Market / broker price"}{draft.triggerPrice != null ? ` · Trigger ${draft.triggerPrice}` : ""}</span></div>
        <div className={styles.cell}><span className={styles.label}>Charges estimate</span><span className={styles.value}>{estimatedCosts ?? "Unavailable"}</span></div>
        <div className={styles.cell}><span className={styles.label}>Margin estimate</span><span className={styles.value}>{marginEstimate ?? "Unavailable"}</span></div>
      </div>
      <div className={styles.ticketSection}>
        <RiskBlock risks={riskWarnings} staleWarning={opportunityFreshness} />
      </div>
      <p className={styles.notice}><span className={styles.liveBoundary}>Before sending:</span> this screen does not place the order. NIVEDGE must check broker access, the current trade details, fresh account security and your confirmation before sending anything.</p>
    </section>
  );
}
