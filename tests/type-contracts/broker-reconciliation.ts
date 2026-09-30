import type { CanonicalOrderDraft } from "@/domain/execution";
import type {
  BrokerReconciliationRequest,
  BrokerReconciliationResult,
  BrokerSubmissionReceipt
} from "@/modules/brokers/adapter";

const order: CanonicalOrderDraft = {
  instrument: {
    market: "NSE",
    symbol: "TEST",
    instrumentId: "canonical-test-instrument"
  },
  side: "buy",
  quantity: 1,
  orderType: "market",
  productType: "delivery",
    validity: "day"
};

const acknowledged: BrokerSubmissionReceipt = {
  status: "broker_acknowledged",
  providerOrderId: "provider-order-1",
  providerRequestId: "provider-request-1",
  acknowledgedAt: "2026-09-27T10:00:00.000Z"
};

const rejectedWithoutProviderOrderId: BrokerSubmissionReceipt = {
  status: "rejected",
  providerRequestId: "provider-request-rejected",
  rejectedAt: "2026-09-27T10:00:03.000Z",
  rejectionReason: "Provider rejected order"
};

const ambiguousWithoutProviderOrderId: BrokerSubmissionReceipt = {
  status: "unknown_reconciling",
  providerRequestId: "provider-request-timeout",
  observedAt: "2026-09-27T10:00:05.000Z"
};

// @ts-expect-error broker_acknowledged must carry authoritative provider order identity.
const invalidAcknowledgedReceipt: BrokerSubmissionReceipt = {
  status: "broker_acknowledged",
  acknowledgedAt: "2026-09-27T10:00:00.000Z"
};

// @ts-expect-error rejected receipts must carry an authoritative rejection reason.
const invalidRejectedReceipt: BrokerSubmissionReceipt = {
  status: "rejected",
  rejectedAt: "2026-09-27T10:00:03.000Z"
};

// @ts-expect-error unknown_reconciling must carry the observation time for the uncertain outcome.
const invalidUnknownReceipt: BrokerSubmissionReceipt = {
  status: "unknown_reconciling"
};

const reconciliationWithoutProviderOrderId: BrokerReconciliationRequest = {
  executionIntentId: "intent-1",
  submissionAttemptId: "attempt-1",
  brokerConnectionId: "broker-connection-1",
  providerCode: "upstox",
  providerCorrelationReference: "NV0123456789ABCDEF01",
  idempotencyReference: "idempotency-1",
  order,
  submittedAt: "2026-09-27T10:00:00.000Z",
  providerRequestId: "provider-request-timeout"
};


// @ts-expect-error reconciliation must remain bound to the exact broker connection used for submission.
const invalidReconciliationWithoutBrokerConnection: BrokerReconciliationRequest = {
  executionIntentId: "intent-1",
  submissionAttemptId: "attempt-1",
  idempotencyReference: "idempotency-1",
  order,
  submittedAt: "2026-09-27T10:00:00.000Z"
};

const matchedFilled: BrokerReconciliationResult = {
  resolution: "matched",
  checkedAt: "2026-09-27T10:01:00.000Z",
  providerOrderId: "provider-order-1",
  normalizedStatus: "filled",
  order: {
    providerOrderId: "provider-order-1",
    providerStatus: "COMPLETE",
    observedAt: "2026-09-27T10:01:00.000Z",
    rawPayloadReference: "evidence/order/1"
  },
  trades: []
};

const matchedRejected: BrokerReconciliationResult = {
  resolution: "matched",
  checkedAt: "2026-09-27T10:01:00.000Z",
  providerOrderId: "provider-order-2",
  normalizedStatus: "rejected",
  rejectionReason: "Provider rejected order",
  order: {
    providerOrderId: "provider-order-2",
    providerStatus: "REJECTED",
    observedAt: "2026-09-27T10:01:00.000Z",
    rawPayloadReference: "evidence/order/2"
  },
  trades: []
};

const stillUnknown: BrokerReconciliationResult = {
  resolution: "still_unknown",
  checkedAt: "2026-09-27T10:01:00.000Z"
};

const conflict: BrokerReconciliationResult = {
  resolution: "conflict",
  checkedAt: "2026-09-27T10:01:00.000Z",
  conflictReason: "Multiple plausible provider orders matched the local submission.",
  candidateProviderOrderIds: ["provider-order-a", "provider-order-b"]
};

// @ts-expect-error matched reconciliation must carry a normalized execution state.
const invalidMatchedMissingStatus: BrokerReconciliationResult = {
  resolution: "matched",
  checkedAt: "2026-09-27T10:01:00.000Z",
  providerOrderId: "provider-order-3",
  order: {
    providerOrderId: "provider-order-3",
    providerStatus: "OPEN",
    observedAt: "2026-09-27T10:01:00.000Z",
    rawPayloadReference: "evidence/order/3"
  },
  trades: []
};

// @ts-expect-error matched rejected reconciliation must carry rejectionReason.
const invalidMatchedRejected: BrokerReconciliationResult = {
  resolution: "matched",
  checkedAt: "2026-09-27T10:01:00.000Z",
  providerOrderId: "provider-order-4",
  normalizedStatus: "rejected",
  order: {
    providerOrderId: "provider-order-4",
    providerStatus: "REJECTED",
    observedAt: "2026-09-27T10:01:00.000Z",
    rawPayloadReference: "evidence/order/4"
  },
  trades: []
};

void [
  acknowledged,
  rejectedWithoutProviderOrderId,
  ambiguousWithoutProviderOrderId,
  invalidAcknowledgedReceipt,
  invalidRejectedReceipt,
  invalidUnknownReceipt,
  reconciliationWithoutProviderOrderId,
  invalidReconciliationWithoutBrokerConnection,
  matchedFilled,
  matchedRejected,
  stillUnknown,
  conflict,
  invalidMatchedMissingStatus,
  invalidMatchedRejected
];
