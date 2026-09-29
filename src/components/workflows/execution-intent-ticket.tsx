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
    <section className={styles.panel} aria-label="Live execution review ticket">
      <div className={styles.panelHead}>
        <div><p className={styles.eyebrow}>Live order review · no automatic submission</p><h3 className={styles.title}>{draft.instrument.market}:{draft.instrument.symbol}</h3></div>
        <BrokerOrderStatus status={intent.status} />
      </div>
      <div className={styles.grid}>
        <div className={styles.cell}><span className={styles.label}>Broker</span><span className={styles.value}>{brokerName}</span></div>
        <div className={styles.cell}><span className={styles.label}>Account</span><span className={styles.value}>{maskedAccountLabel}</span></div>
        <div className={styles.cell}><span className={styles.label}>Opportunity version</span><span className={styles.value}>{opportunityVersionLabel}</span></div>
        <div className={styles.cell}><span className={styles.label}>Side / quantity</span><span className={styles.value}>{draft.side.toUpperCase()} · {draft.quantity}</span></div>
        <div className={styles.cell}><span className={styles.label}>Order type</span><span className={styles.value}>{draft.orderType.replaceAll("_", " ")} · {draft.productType} · {draft.validity.toUpperCase()}</span></div>
        <div className={styles.cell}><span className={styles.label}>Price context</span><span className={styles.value}>{draft.limitPrice != null ? `Limit ${draft.limitPrice}` : "Market / broker-determined"}{draft.triggerPrice != null ? ` · Trigger ${draft.triggerPrice}` : ""}</span></div>
        <div className={styles.cell}><span className={styles.label}>Estimated costs</span><span className={styles.value}>{estimatedCosts ?? "Unavailable — do not infer zero"}</span></div>
        <div className={styles.cell}><span className={styles.label}>Margin estimate</span><span className={styles.value}>{marginEstimate ?? "Unavailable"}</span></div>
      </div>
      <div className={styles.ticketSection}>
        <RiskBlock risks={riskWarnings} staleWarning={opportunityFreshness} />
      </div>
      <p className={styles.notice}><span className={styles.liveBoundary}>Live boundary:</span> this ticket does not submit an order. A separate server action must re-check capability, exact opportunity/order-draft version, recent TOTP step-up and explicit confirmation before broker submission.</p>
    </section>
  );
}
