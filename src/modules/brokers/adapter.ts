import type { BrokerCapability, BrokerConnectionStatus } from "@/domain/broker";
import type { CanonicalOrderDraft } from "@/domain/execution";
import type {
  ExecutionSubmissionOutcome,
  ExecutionSubmissionReconciliationContext
} from "@/domain/execution-submission";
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
 * Normalized submission outcomes are domain-owned. Acknowledgement is not fill
 * evidence; authoritative rejection is terminal; ambiguity must reconcile
 * before any retry.
 */
export type BrokerSubmissionReceipt = ExecutionSubmissionOutcome;

export type BrokerReconciliationRequest =
  ExecutionSubmissionReconciliationContext;

export type BrokerReconciliationResult =
  | {
      resolution: "matched";
      checkedAt: string;
      order: BrokerOrderEvidenceRecord;
      trades: readonly BrokerTradeEvidenceRecord[];
    }
  | {
      resolution: "still_unknown";
      checkedAt: string;
    }
  | {
      resolution: "conflict";
      checkedAt: string;
      candidateProviderOrderIds: readonly string[];
    };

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
  submitOrder(
    connectionId: string,
    command: BrokerSubmissionCommand
  ): Promise<BrokerSubmissionReceipt>;
  reconcileSubmission(
    connectionId: string,
    request: BrokerReconciliationRequest
  ): Promise<BrokerReconciliationResult>;
}
