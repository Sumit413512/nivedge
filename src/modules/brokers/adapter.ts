import type { BrokerCapability, BrokerConnectionStatus } from "@/domain/broker";
import type { CanonicalOrderDraft, ExecutionIntentStatus } from "@/domain/execution";
import type { BrokerProviderCode } from "./provider-policy";

export interface BrokerAuthorizationStart {
  authorizationUrl: string;
  stateReference: string;
}

export interface BrokerConnectionProjection {
  connectionId: string;
  providerCode: BrokerProviderCode;
  maskedAccountLabel: string;
  status: BrokerConnectionStatus;
  capabilities: readonly BrokerCapability[];
  lastSuccessfulSyncAt?: string;
}

export interface BrokerOrderEvidenceRecord {
  providerOrderId: string;
  providerStatus: string;
  observedAt: string;
  rawPayloadReference: string;
}

export interface BrokerTradeEvidenceRecord {
  providerTradeId: string;
  providerOrderId: string;
  observedAt: string;
  rawPayloadReference: string;
}

export interface BrokerSubmissionCommand {
  executionIntentId: string;
  submissionAttemptId: string;
  idempotencyReference: string;
  order: CanonicalOrderDraft;
}

/**
 * Submission acknowledgment is never fill evidence. Ambiguous transport/provider
 * outcomes return unknown_reconciling and must be reconciled before any retry.
 */
export interface BrokerSubmissionReceipt {
  status: Extract<ExecutionIntentStatus, "broker_acknowledged" | "unknown_reconciling">;
  providerOrderId?: string;
  providerRequestId?: string;
  acknowledgedAt?: string;
}

export interface BrokerConnectionAdapter {
  readonly providerCode: BrokerProviderCode;
  beginAuthorization(input: { userId: string; returnUrl: string }): Promise<BrokerAuthorizationStart>;
  completeAuthorization(input: { userId: string; callbackUrl: string; stateReference: string }): Promise<BrokerConnectionProjection>;
  disconnect(connectionId: string): Promise<void>;
  getConnection(connectionId: string): Promise<BrokerConnectionProjection>;
}

export interface BrokerEvidenceAdapter {
  readonly providerCode: BrokerProviderCode;
  listOrders(connectionId: string): Promise<readonly BrokerOrderEvidenceRecord[]>;
  listTrades(connectionId: string): Promise<readonly BrokerTradeEvidenceRecord[]>;
}

/** Optional execution surface, instantiated only for approved/provider-capable integrations. */
export interface BrokerExecutionAdapter {
  readonly providerCode: BrokerProviderCode;
  submitOrder(connectionId: string, command: BrokerSubmissionCommand): Promise<BrokerSubmissionReceipt>;
  reconcileOrder(connectionId: string, providerOrderId: string): Promise<BrokerOrderEvidenceRecord>;
}
