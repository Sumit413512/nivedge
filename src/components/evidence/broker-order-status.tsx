import type { ExecutionIntentStatus } from "@/domain/execution";
import styles from "./evidence-primitives.module.css";

const statusLabels: Record<ExecutionIntentStatus, string> = {
  draft: "Draft",
  awaiting_confirmation: "Awaiting confirmation",
  confirmed: "Confirmed — not yet submitted",
  submitting: "Submitting to broker",
  broker_acknowledged: "Broker acknowledged",
  partially_filled: "Partially filled",
  filled: "Filled",
  rejected: "Rejected",
  cancelled: "Cancelled",
  expired: "Expired",
  unknown_reconciling: "Unknown — reconciling with broker"
};

export interface BrokerOrderStatusProps {
  status: ExecutionIntentStatus;
  detail?: string;
}

export function BrokerOrderStatus({ status, detail }: BrokerOrderStatusProps) {
  const text = detail ? `${statusLabels[status]}. ${detail}` : statusLabels[status];

  return (
    <span className={styles.orderStatus} data-status={status} role="status" aria-live="polite">
      <span className={styles.orderStatusMarker} aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
