import {
  createCanonicalOrderDraft,
  type CanonicalOrderDraft,
  type ExecutionConfirmation,
  type ExecutionIntent,
  type ExecutionIntentStatus
} from "./execution";
import type { LiveExecutionControlPermit } from "./execution-controls";
import type { PreTradeSafetyPermit } from "./execution-pretrade";
import type { ProviderExecutionReadinessPermit } from "./provider-execution-readiness";
import {
  createProviderOrderCompatibilityReference,
  type ProviderOrderCompatibilityPermit
} from "./provider-order-compatibility";
import { createProviderCorrelationReference } from "./provider-correlation";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "./validation";

export const executionSubmissionAttemptStatuses = [
  "prepared",
  "dispatched",
  "broker_acknowledged",
  "rejected",
  "unknown_reconciling"
] as const;

export type ExecutionSubmissionAttemptStatus =
  (typeof executionSubmissionAttemptStatuses)[number];

export interface ExecutionSubmissionAttempt {
  readonly id: string;
  readonly executionIntentId: string;
  readonly confirmationId: string;
  readonly userId: string;
  readonly brokerConnectionId: string;
  readonly orderDraftVersion: number;
  readonly idempotencyReference: string;
  readonly orderSnapshot: CanonicalOrderDraft;
  readonly status: ExecutionSubmissionAttemptStatus;
  readonly preparedAt: string;
  readonly dispatchedAt?: string;
  readonly outcomeObservedAt?: string;
  readonly providerOrderId?: string;
  readonly providerRequestId?: string;
  readonly rejectionReason?: string;
  readonly providerCode?: string;
  readonly liveControlEvaluatedAt?: string;
  readonly liveControlReferences?: readonly string[];
  readonly preTradeEvaluatedAt?: string;
  readonly preTradePolicyReference?: string;
  readonly preTradeEvidenceReferences?: readonly string[];
  readonly preTradeBrokerConnectionLastSuccessfulSyncAt?: string;
  readonly preTradeMaxBrokerConnectionSyncAgeSeconds?: number;
  readonly preTradeReferencePrice?: number;
  readonly preTradeEstimatedNotional?: number;
  readonly preTradeMaxObservedOrderPriceDeviationBps?: number;
  readonly providerReadinessEvaluatedAt?: string;
  readonly providerReadinessPolicyReference?: string;
  readonly providerReadinessEnvironmentEvidenceReference?: string;
  readonly providerReadinessStaticIpRequiredForOrderMutation?: boolean;
  readonly providerReadinessStaticIpEvidenceReference?: string;
  readonly providerReadinessOutboundStaticIp?: string;
  readonly providerReadinessMatchedRegisteredStaticIp?: string;
  readonly providerCompatibilityEvaluatedAt?: string;
  readonly providerCompatibilityPolicyReference?: string;
  readonly providerCompatibilityReference?: string;
  readonly providerInstrumentReference?: string;
  readonly providerMarketCode?: string;
  readonly providerOrderTypeCode?: string;
  readonly providerProductCode?: string;
  readonly providerValidityCode?: string;
  readonly providerInstrumentEvidenceReference?: string;
  readonly providerInstrumentEvidenceObservedAt?: string;
  readonly providerInstrumentEvidenceValidUntil?: string;
  readonly providerQuantityStep?: number;
  readonly providerTickSize?: number;
  readonly lastReconciledAt?: string;
  readonly lastConflictReason?: string;
  readonly lastConflictCandidateProviderOrderIds?: readonly string[];
}

export type ExecutionSubmissionOutcome =
  | {
      readonly status: Extract<ExecutionIntentStatus, "broker_acknowledged">;
      readonly providerOrderId: string;
      readonly providerRequestId?: string;
      readonly acknowledgedAt: string;
    }
  | {
      readonly status: Extract<ExecutionIntentStatus, "rejected">;
      readonly providerOrderId?: string;
      readonly providerRequestId?: string;
      readonly rejectedAt: string;
      readonly rejectionReason: string;
    }
  | {
      readonly status: Extract<ExecutionIntentStatus, "unknown_reconciling">;
      readonly providerOrderId?: string;
      readonly providerRequestId?: string;
      readonly observedAt: string;
    };

export interface ExecutionSubmissionOutcomeResult {
  readonly intent: ExecutionIntent;
  readonly attempt: ExecutionSubmissionAttempt;
}

export interface ExecutionSubmissionCommand {
  readonly executionIntentId: string;
  readonly submissionAttemptId: string;
  readonly brokerConnectionId: string;
  readonly idempotencyReference: string;
  readonly providerCode: string;
  readonly controlReferences: readonly string[];
  readonly preTradePolicyReference: string;
  readonly preTradeEvidenceReferences: readonly string[];
  readonly brokerConnectionLastSuccessfulSyncAt: string;
  readonly maxBrokerConnectionSyncAgeSeconds: number;
  readonly providerReadinessPolicyReference: string;
  readonly providerReadinessEnvironmentEvidenceReference: string;
  readonly providerReadinessStaticIpRequiredForOrderMutation: boolean;
  readonly providerReadinessStaticIpEvidenceReference?: string;
  readonly providerReadinessOutboundStaticIp?: string;
  readonly providerReadinessMatchedRegisteredStaticIp?: string;
  readonly providerCompatibilityPolicyReference: string;
  readonly providerCompatibilityReference: string;
  readonly providerInstrumentReference: string;
  readonly providerMarketCode?: string;
  readonly providerOrderTypeCode: string;
  readonly providerProductCode: string;
  readonly providerValidityCode: string;
  readonly providerInstrumentEvidenceReference: string;
  readonly providerInstrumentEvidenceObservedAt: string;
  readonly providerInstrumentEvidenceValidUntil: string;
  readonly providerQuantityStep: number;
  readonly providerTickSize?: number;
  readonly referencePrice: number;
  readonly estimatedNotional: number;
  readonly order: CanonicalOrderDraft;
}

export interface ExecutionSubmissionReconciliationContext {
  readonly executionIntentId: string;
  readonly submissionAttemptId: string;
  readonly brokerConnectionId: string;
  readonly providerCode: string;
  readonly providerCorrelationReference: string;
  readonly idempotencyReference: string;
  readonly order: CanonicalOrderDraft;
  readonly submittedAt: string;
  readonly providerOrderId?: string;
  readonly providerRequestId?: string;
}

export const reconciledExecutionStatuses = [
  "broker_acknowledged",
  "partially_filled",
  "filled",
  "rejected",
  "cancelled"
] as const;

export type ReconciledExecutionStatus =
  (typeof reconciledExecutionStatuses)[number];

type NonRejectedReconciledExecutionStatus = Exclude<
  ReconciledExecutionStatus,
  "rejected"
>;

export type ExecutionSubmissionReconciliationOutcome =
  | {
      readonly resolution: "matched";
      readonly checkedAt: string;
      readonly providerOrderId: string;
      readonly providerRequestId?: string;
      readonly normalizedStatus: NonRejectedReconciledExecutionStatus;
    }
  | {
      readonly resolution: "matched";
      readonly checkedAt: string;
      readonly providerOrderId: string;
      readonly providerRequestId?: string;
      readonly normalizedStatus: Extract<ReconciledExecutionStatus, "rejected">;
      readonly rejectionReason: string;
    }
  | {
      readonly resolution: "still_unknown";
      readonly checkedAt: string;
    }
  | {
      readonly resolution: "conflict";
      readonly checkedAt: string;
      readonly conflictReason: string;
      readonly candidateProviderOrderIds: readonly string[];
    };

function requireReconciledExecutionStatus(
  value: string
): ReconciledExecutionStatus {
  if (!(reconciledExecutionStatuses as readonly string[]).includes(value)) {
    throw new TypeError("normalizedStatus is not supported.");
  }
  return value as ReconciledExecutionStatus;
}

function requirePositiveVersion(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${name} must be a positive safe integer.`);
  }
  return value;
}

function requireNonNegativeSafeInteger(
  value: number,
  name: string
): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${name} must be a non-negative safe integer.`);
  }
  return value;
}

function requirePositiveSafeInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${name} must be a positive safe integer.`);
  }
  return value;
}

function requireOptionalPositiveFinite(
  value: number | undefined,
  name: string
): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isFinite(value) || value <= 0) {
    throw new TypeError(`${name} must be a finite number greater than zero.`);
  }
  return value;
}

function isPriceAlignedToTick(price: number, tickSize: number): boolean {
  const ratio = price / tickSize;
  const nearest = Math.round(ratio);
  return Math.abs(ratio - nearest) <= 1e-9 * Math.max(1, Math.abs(ratio));
}

function requireOptionalText(
  value: string | undefined,
  name: string
): string | undefined {
  return value === undefined ? undefined : requireNonEmptyText(value, name);
}

function requireAttemptBinding(
  intent: ExecutionIntent,
  attempt: ExecutionSubmissionAttempt
): void {
  if (
    attempt.executionIntentId !== intent.id ||
    attempt.userId !== intent.userId ||
    attempt.brokerConnectionId !== intent.brokerConnectionId ||
    attempt.orderDraftVersion !== intent.orderDraftVersion
  ) {
    throw new TypeError(
      "Submission attempt does not match the exact intent/user/broker/order-draft version."
    );
  }
}

function requireAttemptStatus(
  attempt: ExecutionSubmissionAttempt,
  expected: ExecutionSubmissionAttemptStatus,
  action: string
): void {
  if (attempt.status !== expected) {
    throw new TypeError(
      `${action} is not allowed while submission attempt status=${attempt.status}.`
    );
  }
}

function requireAtOrAfter(
  value: string,
  lowerBound: string,
  name: string,
  lowerBoundName: string
): string {
  const normalized = requireIso8601Timestamp(value, name);
  if (
    iso8601TimestampMs(normalized, name) <
    iso8601TimestampMs(lowerBound, lowerBoundName)
  ) {
    throw new TypeError(`${name} cannot be earlier than ${lowerBoundName}.`);
  }
  return normalized;
}

function requireWithinIntentWindow(
  intent: ExecutionIntent,
  value: string,
  name: string
): string {
  const normalized = requireIso8601Timestamp(value, name);
  const atMs = iso8601TimestampMs(normalized, name);
  const createdAtMs = iso8601TimestampMs(intent.createdAt, "intent.createdAt");
  const expiresAtMs = iso8601TimestampMs(intent.expiresAt, "intent.expiresAt");

  if (atMs < createdAtMs) {
    throw new TypeError(`${name} cannot be earlier than intent.createdAt.`);
  }

  if (atMs >= expiresAtMs) {
    throw new TypeError(`${name} must be earlier than intent.expiresAt.`);
  }

  return normalized;
}

function deriveIdempotencyReference(
  intentId: string,
  orderDraftVersion: number,
  confirmationId: string
): string {
  return [
    "nivedge-submission-v1",
    intentId,
    String(orderDraftVersion),
    confirmationId
  ].join(":");
}

/**
 * Creates the durable logical submission identity from an already-consumed
 * confirmation. Repeating this pure construction with the same intent and
 * confirmation yields the same idempotencyReference, allowing persistence to
 * enforce one logical submission even across request retries.
 */
export function createExecutionSubmissionAttempt(
  intent: ExecutionIntent,
  confirmation: ExecutionConfirmation,
  attemptId: string
): ExecutionSubmissionAttempt {
  if (intent.status !== "submitting") {
    throw new TypeError(
      `createExecutionSubmissionAttempt is not allowed while execution intent status=${intent.status}.`
    );
  }

  if (confirmation.consumedAt === undefined) {
    throw new TypeError(
      "Execution confirmation must be consumed before a submission attempt can exist."
    );
  }

  if (
    confirmation.intentId !== intent.id ||
    confirmation.userId !== intent.userId ||
    confirmation.orderDraftVersion !== intent.orderDraftVersion
  ) {
    throw new TypeError(
      "Execution confirmation does not match the exact intent/user/order-draft version."
    );
  }

  const version = requirePositiveVersion(
    intent.orderDraftVersion,
    "intent.orderDraftVersion"
  );
  const intentId = requireNonEmptyText(intent.id, "intent.id");
  const confirmationId = requireNonEmptyText(
    confirmation.id,
    "confirmation.id"
  );
  const consumedAt = requireWithinIntentWindow(
    intent,
    confirmation.consumedAt,
    "confirmation.consumedAt"
  );
  const confirmedAt = requireWithinIntentWindow(
    intent,
    confirmation.confirmedAt,
    "confirmation.confirmedAt"
  );

  if (
    iso8601TimestampMs(consumedAt, "confirmation.consumedAt") <
    iso8601TimestampMs(confirmedAt, "confirmation.confirmedAt")
  ) {
    throw new TypeError(
      "confirmation.consumedAt cannot be earlier than confirmation.confirmedAt."
    );
  }

  requireNonEmptyText(
    confirmation.confirmationNonceHash,
    "confirmationNonceHash"
  );

  return {
    id: requireNonEmptyText(attemptId, "submissionAttempt.id"),
    executionIntentId: intentId,
    confirmationId,
    userId: requireNonEmptyText(intent.userId, "intent.userId"),
    brokerConnectionId: requireNonEmptyText(
      intent.brokerConnectionId,
      "intent.brokerConnectionId"
    ),
    orderDraftVersion: version,
    idempotencyReference: deriveIdempotencyReference(
      intentId,
      version,
      confirmationId
    ),
    orderSnapshot: createCanonicalOrderDraft(intent.orderDraft),
    status: "prepared",
    preparedAt: consumedAt
  };
}

/**
 * Marks the first and only outbound dispatch for this attempt. Once an attempt
 * is dispatched, no domain transition can return it to prepared.
 */
export function markExecutionSubmissionAttemptDispatched(
  intent: ExecutionIntent,
  attempt: ExecutionSubmissionAttempt,
  dispatchedAt: string,
  controlPermit: LiveExecutionControlPermit,
  preTradePermit: PreTradeSafetyPermit,
  providerReadinessPermit: ProviderExecutionReadinessPermit,
  providerCompatibilityPermit: ProviderOrderCompatibilityPermit
): ExecutionSubmissionAttempt {
  if (intent.status !== "submitting") {
    throw new TypeError(
      `markExecutionSubmissionAttemptDispatched is not allowed while execution intent status=${intent.status}.`
    );
  }

  requireAttemptBinding(intent, attempt);
  requireAttemptStatus(
    attempt,
    "prepared",
    "markExecutionSubmissionAttemptDispatched"
  );

  const dispatchedWithinIntentWindow = requireWithinIntentWindow(
    intent,
    dispatchedAt,
    "dispatchedAt"
  );
  const normalizedDispatchedAt = requireAtOrAfter(
    dispatchedWithinIntentWindow,
    attempt.preparedAt,
    "dispatchedAt",
    "attempt.preparedAt"
  );

  if (!controlPermit || controlPermit.allowed !== true) {
    throw new TypeError(
      "A valid live execution control permit is required before dispatch."
    );
  }

  if (!preTradePermit || preTradePermit.allowed !== true) {
    throw new TypeError(
      "A valid pre-trade safety permit is required before dispatch."
    );
  }

  if (!providerReadinessPermit || providerReadinessPermit.allowed !== true) {
    throw new TypeError(
      "A valid provider execution readiness permit is required before dispatch."
    );
  }

  if (
    !providerCompatibilityPermit ||
    providerCompatibilityPermit.allowed !== true
  ) {
    throw new TypeError(
      "A valid provider order compatibility permit is required before dispatch."
    );
  }

  if (
    controlPermit.executionIntentId !== intent.id ||
    controlPermit.brokerConnectionId !== intent.brokerConnectionId ||
    controlPermit.opportunityVersionId !== intent.opportunityVersionId
  ) {
    throw new TypeError(
      "Live execution control permit does not match the exact intent/broker/opportunity binding."
    );
  }

  if (
    preTradePermit.executionIntentId !== intent.id ||
    preTradePermit.userId !== intent.userId ||
    preTradePermit.brokerConnectionId !== intent.brokerConnectionId ||
    preTradePermit.opportunityVersionId !== intent.opportunityVersionId ||
    preTradePermit.orderDraftVersion !== intent.orderDraftVersion
  ) {
    throw new TypeError(
      "Pre-trade safety permit does not match the exact intent/user/broker/opportunity/order-draft version."
    );
  }

  if (
    providerCompatibilityPermit.executionIntentId !== intent.id ||
    providerCompatibilityPermit.userId !== intent.userId ||
    providerCompatibilityPermit.brokerConnectionId !==
      intent.brokerConnectionId ||
    providerCompatibilityPermit.opportunityVersionId !==
      intent.opportunityVersionId ||
    providerCompatibilityPermit.orderDraftVersion !==
      intent.orderDraftVersion
  ) {
    throw new TypeError(
      "Provider order compatibility permit does not match the exact intent/user/broker/opportunity/order-draft version."
    );
  }

  if (
    controlPermit.providerCode !== preTradePermit.providerCode ||
    controlPermit.providerCode !== providerReadinessPermit.providerCode ||
    controlPermit.providerCode !== providerCompatibilityPermit.providerCode
  ) {
    throw new TypeError(
      "Live execution control, pre-trade, provider-readiness and provider-compatibility permits must target the same provider."
    );
  }

  const dispatchedAtMs = iso8601TimestampMs(
    normalizedDispatchedAt,
    "dispatchedAt"
  );
  if (
    iso8601TimestampMs(
      controlPermit.evaluatedAt,
      "controlPermit.evaluatedAt"
    ) !== dispatchedAtMs
  ) {
    throw new TypeError(
      "Live execution control permit must be evaluated at the dispatch timestamp."
    );
  }

  if (
    iso8601TimestampMs(
      preTradePermit.evaluatedAt,
      "preTradePermit.evaluatedAt"
    ) !== dispatchedAtMs
  ) {
    throw new TypeError(
      "Pre-trade safety permit must be evaluated at the dispatch timestamp."
    );
  }

  if (
    iso8601TimestampMs(
      providerReadinessPermit.evaluatedAt,
      "providerReadinessPermit.evaluatedAt"
    ) !== dispatchedAtMs
  ) {
    throw new TypeError(
      "Provider execution readiness permit must be evaluated at the dispatch timestamp."
    );
  }

  if (
    iso8601TimestampMs(
      providerCompatibilityPermit.evaluatedAt,
      "providerCompatibilityPermit.evaluatedAt"
    ) !== dispatchedAtMs
  ) {
    throw new TypeError(
      "Provider order compatibility permit must be evaluated at the dispatch timestamp."
    );
  }

  if (
    !Array.isArray(controlPermit.controlReferences) ||
    controlPermit.controlReferences.length !== 4
  ) {
    throw new TypeError(
      "Live execution control permit must retain all four control references."
    );
  }

  if (
    !Array.isArray(preTradePermit.evidenceReferences) ||
    preTradePermit.evidenceReferences.length < 3
  ) {
    throw new TypeError(
      "Pre-trade safety permit must retain required evidence references."
    );
  }

  const liveControlReferences = controlPermit.controlReferences.map(
    (reference, index) =>
      requireNonEmptyText(reference, `controlPermit.controlReferences[${index}]`)
  );
  const preTradeEvidenceReferences = preTradePermit.evidenceReferences.map(
    (reference, index) =>
      requireNonEmptyText(reference, `preTradePermit.evidenceReferences[${index}]`)
  );

  const brokerConnectionLastSuccessfulSyncAt = requireIso8601Timestamp(
    preTradePermit.brokerConnectionLastSuccessfulSyncAt,
    "preTradePermit.brokerConnectionLastSuccessfulSyncAt"
  );
  const maxBrokerConnectionSyncAgeSeconds = requireNonNegativeSafeInteger(
    preTradePermit.maxBrokerConnectionSyncAgeSeconds,
    "preTradePermit.maxBrokerConnectionSyncAgeSeconds"
  );
  const brokerSyncAgeSeconds =
    (dispatchedAtMs -
      iso8601TimestampMs(
        brokerConnectionLastSuccessfulSyncAt,
        "preTradePermit.brokerConnectionLastSuccessfulSyncAt"
      )) /
    1000;

  if (brokerSyncAgeSeconds < 0) {
    throw new TypeError(
      "preTradePermit.brokerConnectionLastSuccessfulSyncAt cannot be later than dispatchedAt."
    );
  }

  if (brokerSyncAgeSeconds > maxBrokerConnectionSyncAgeSeconds) {
    throw new TypeError(
      "preTradePermit broker connection sync evidence is stale at dispatch."
    );
  }

  const providerReadinessPolicyReference = requireNonEmptyText(
    providerReadinessPermit.policyReference,
    "providerReadinessPermit.policyReference"
  );
  const providerReadinessEnvironmentEvidenceReference = requireNonEmptyText(
    providerReadinessPermit.environmentEvidenceReference,
    "providerReadinessPermit.environmentEvidenceReference"
  );
  const providerReadinessStaticIpEvidenceReference = requireOptionalText(
    providerReadinessPermit.staticIpEvidenceReference,
    "providerReadinessPermit.staticIpEvidenceReference"
  );
  const providerReadinessOutboundStaticIp = requireOptionalText(
    providerReadinessPermit.outboundStaticIp,
    "providerReadinessPermit.outboundStaticIp"
  );
  const providerReadinessMatchedRegisteredStaticIp = requireOptionalText(
    providerReadinessPermit.matchedRegisteredStaticIp,
    "providerReadinessPermit.matchedRegisteredStaticIp"
  );

  if (
    providerReadinessPermit.staticIpRequiredForOrderMutation &&
    (
      providerReadinessStaticIpEvidenceReference === undefined ||
      providerReadinessOutboundStaticIp === undefined ||
      providerReadinessMatchedRegisteredStaticIp === undefined
    )
  ) {
    throw new TypeError(
      "Provider readiness permit must retain static-IP proof when order mutation requires it."
    );
  }

  if (
    providerReadinessOutboundStaticIp !== undefined &&
    providerReadinessMatchedRegisteredStaticIp !== undefined &&
    providerReadinessOutboundStaticIp !== providerReadinessMatchedRegisteredStaticIp
  ) {
    throw new TypeError(
      "Provider readiness permit outbound static IP must match registered static-IP evidence."
    );
  }

  const providerCompatibilityPolicyReference = requireNonEmptyText(
    providerCompatibilityPermit.policyReference,
    "providerCompatibilityPermit.policyReference"
  );
  const providerCompatibilityReference = requireNonEmptyText(
    providerCompatibilityPermit.compatibilityReference,
    "providerCompatibilityPermit.compatibilityReference"
  );
  const providerInstrumentReference = requireNonEmptyText(
    providerCompatibilityPermit.providerInstrumentReference,
    "providerCompatibilityPermit.providerInstrumentReference"
  );
  const providerMarketCode = requireOptionalText(
    providerCompatibilityPermit.providerMarketCode,
    "providerCompatibilityPermit.providerMarketCode"
  );
  const providerOrderTypeCode = requireNonEmptyText(
    providerCompatibilityPermit.providerOrderTypeCode,
    "providerCompatibilityPermit.providerOrderTypeCode"
  );
  const providerProductCode = requireNonEmptyText(
    providerCompatibilityPermit.providerProductCode,
    "providerCompatibilityPermit.providerProductCode"
  );
  const providerValidityCode = requireNonEmptyText(
    providerCompatibilityPermit.providerValidityCode,
    "providerCompatibilityPermit.providerValidityCode"
  );
  const providerInstrumentEvidenceReference = requireNonEmptyText(
    providerCompatibilityPermit.instrumentEvidenceReference,
    "providerCompatibilityPermit.instrumentEvidenceReference"
  );
  const providerInstrumentEvidenceObservedAt = requireIso8601Timestamp(
    providerCompatibilityPermit.instrumentEvidenceObservedAt,
    "providerCompatibilityPermit.instrumentEvidenceObservedAt"
  );
  const providerInstrumentEvidenceValidUntil = requireIso8601Timestamp(
    providerCompatibilityPermit.instrumentEvidenceValidUntil,
    "providerCompatibilityPermit.instrumentEvidenceValidUntil"
  );
  const providerQuantityStep = requirePositiveSafeInteger(
    providerCompatibilityPermit.quantityStep,
    "providerCompatibilityPermit.quantityStep"
  );
  const providerTickSize = requireOptionalPositiveFinite(
    providerCompatibilityPermit.tickSize,
    "providerCompatibilityPermit.tickSize"
  );

  const evidenceObservedAtMs = iso8601TimestampMs(
    providerInstrumentEvidenceObservedAt,
    "providerCompatibilityPermit.instrumentEvidenceObservedAt"
  );
  const evidenceValidUntilMs = iso8601TimestampMs(
    providerInstrumentEvidenceValidUntil,
    "providerCompatibilityPermit.instrumentEvidenceValidUntil"
  );

  if (evidenceValidUntilMs <= evidenceObservedAtMs) {
    throw new TypeError(
      "Provider instrument evidence validUntil must be later than observedAt."
    );
  }
  if (evidenceObservedAtMs > dispatchedAtMs) {
    throw new TypeError(
      "Provider instrument evidence observedAt cannot be later than dispatchedAt."
    );
  }
  if (dispatchedAtMs >= evidenceValidUntilMs) {
    throw new TypeError(
      "Provider instrument evidence must still be valid at dispatchedAt."
    );
  }
  if (attempt.orderSnapshot.quantity % providerQuantityStep !== 0) {
    throw new TypeError(
      "Provider compatibility quantity step does not match the durable order quantity."
    );
  }

  const hasExplicitProviderPrice =
    attempt.orderSnapshot.limitPrice !== undefined ||
    attempt.orderSnapshot.triggerPrice !== undefined;

  if (hasExplicitProviderPrice && providerTickSize === undefined) {
    throw new TypeError(
      "Price-bearing provider-compatible order must retain tick-size evidence."
    );
  }
  if (
    providerTickSize !== undefined &&
    attempt.orderSnapshot.limitPrice !== undefined &&
    !isPriceAlignedToTick(attempt.orderSnapshot.limitPrice, providerTickSize)
  ) {
    throw new TypeError(
      "Provider compatibility tick size does not align with durable limitPrice."
    );
  }
  if (
    providerTickSize !== undefined &&
    attempt.orderSnapshot.triggerPrice !== undefined &&
    !isPriceAlignedToTick(attempt.orderSnapshot.triggerPrice, providerTickSize)
  ) {
    throw new TypeError(
      "Provider compatibility tick size does not align with durable triggerPrice."
    );
  }

  const orderProviderInstrumentReference =
    attempt.orderSnapshot.instrument.brokerInstrumentId;
  if (
    orderProviderInstrumentReference === undefined ||
    requireNonEmptyText(
      orderProviderInstrumentReference,
      "attempt.orderSnapshot.instrument.brokerInstrumentId"
    ) !== providerInstrumentReference
  ) {
    throw new TypeError(
      "Provider order compatibility instrument reference must match the durable canonical order snapshot."
    );
  }

  const expectedProviderCompatibilityReference =
    createProviderOrderCompatibilityReference({
      executionIntentId: intent.id,
      orderDraftVersion: intent.orderDraftVersion,
      providerCode: providerCompatibilityPermit.providerCode,
      policyReference: providerCompatibilityPolicyReference,
      providerInstrumentReference,
      ...(providerMarketCode === undefined ? {} : { providerMarketCode }),
      providerOrderTypeCode,
      providerProductCode,
      providerValidityCode,
      instrumentEvidenceReference: providerInstrumentEvidenceReference,
      instrumentEvidenceObservedAt: providerInstrumentEvidenceObservedAt,
      instrumentEvidenceValidUntil: providerInstrumentEvidenceValidUntil,
      quantityStep: providerQuantityStep,
      ...(providerTickSize === undefined ? {} : { tickSize: providerTickSize })
    });

  if (
    providerCompatibilityReference !==
    expectedProviderCompatibilityReference
  ) {
    throw new TypeError(
      "Provider order compatibility reference does not match its exact durable encoding evidence."
    );
  }

  const preTradeReferencePrice = preTradePermit.referencePrice;
  const preTradeEstimatedNotional = preTradePermit.estimatedNotional;
  const preTradeMaxObservedOrderPriceDeviationBps =
    preTradePermit.maxObservedOrderPriceDeviationBps;

  if (
    !Number.isFinite(preTradeReferencePrice) ||
    preTradeReferencePrice <= 0
  ) {
    throw new TypeError(
      "preTradePermit.referencePrice must be a finite number greater than zero."
    );
  }

  if (
    !Number.isFinite(preTradeEstimatedNotional) ||
    preTradeEstimatedNotional <= 0
  ) {
    throw new TypeError(
      "preTradePermit.estimatedNotional must be a finite number greater than zero."
    );
  }

  if (
    !Number.isFinite(preTradeMaxObservedOrderPriceDeviationBps) ||
    preTradeMaxObservedOrderPriceDeviationBps < 0
  ) {
    throw new TypeError(
      "preTradePermit.maxObservedOrderPriceDeviationBps must be finite and non-negative."
    );
  }

  return {
    ...attempt,
    orderSnapshot: createCanonicalOrderDraft(attempt.orderSnapshot),
    idempotencyReference: requireNonEmptyText(
      attempt.idempotencyReference,
      "idempotencyReference"
    ),
    status: "dispatched",
    dispatchedAt: normalizedDispatchedAt,
    providerCode: requireNonEmptyText(
      controlPermit.providerCode,
      "controlPermit.providerCode"
    ),
    liveControlEvaluatedAt: requireIso8601Timestamp(
      controlPermit.evaluatedAt,
      "controlPermit.evaluatedAt"
    ),
    liveControlReferences,
    preTradeEvaluatedAt: requireIso8601Timestamp(
      preTradePermit.evaluatedAt,
      "preTradePermit.evaluatedAt"
    ),
    preTradePolicyReference: requireNonEmptyText(
      preTradePermit.policyReference,
      "preTradePermit.policyReference"
    ),
    preTradeEvidenceReferences,
    preTradeBrokerConnectionLastSuccessfulSyncAt:
      brokerConnectionLastSuccessfulSyncAt,
    preTradeMaxBrokerConnectionSyncAgeSeconds:
      maxBrokerConnectionSyncAgeSeconds,
    preTradeReferencePrice,
    preTradeEstimatedNotional,
    preTradeMaxObservedOrderPriceDeviationBps,
    providerReadinessEvaluatedAt: requireIso8601Timestamp(
      providerReadinessPermit.evaluatedAt,
      "providerReadinessPermit.evaluatedAt"
    ),
    providerReadinessPolicyReference,
    providerReadinessEnvironmentEvidenceReference,
    providerReadinessStaticIpRequiredForOrderMutation:
      providerReadinessPermit.staticIpRequiredForOrderMutation,
    ...(providerReadinessStaticIpEvidenceReference === undefined
      ? {}
      : {
          providerReadinessStaticIpEvidenceReference
        }),
    ...(providerReadinessOutboundStaticIp === undefined
      ? {}
      : { providerReadinessOutboundStaticIp }),
    ...(providerReadinessMatchedRegisteredStaticIp === undefined
      ? {}
      : { providerReadinessMatchedRegisteredStaticIp }),
    providerCompatibilityEvaluatedAt: requireIso8601Timestamp(
      providerCompatibilityPermit.evaluatedAt,
      "providerCompatibilityPermit.evaluatedAt"
    ),
    providerCompatibilityPolicyReference,
    providerCompatibilityReference,
    providerInstrumentReference,
    ...(providerMarketCode === undefined ? {} : { providerMarketCode }),
    providerOrderTypeCode,
    providerProductCode,
    providerValidityCode,
    providerInstrumentEvidenceReference,
    providerInstrumentEvidenceObservedAt,
    providerInstrumentEvidenceValidUntil,
    providerQuantityStep,
    ...(providerTickSize === undefined ? {} : { providerTickSize })
  };
}

/**
 * Builds the exact broker command only from a durable dispatched attempt that
 * already contains kill-control, pre-trade, provider-readiness and provider-order compatibility evidence.
 */
export function createExecutionSubmissionCommand(
  intent: ExecutionIntent,
  attempt: ExecutionSubmissionAttempt
): ExecutionSubmissionCommand {
  if (intent.status !== "submitting") {
    throw new TypeError(
      `createExecutionSubmissionCommand is not allowed while execution intent status=${intent.status}.`
    );
  }

  requireAttemptBinding(intent, attempt);
  requireAttemptStatus(
    attempt,
    "dispatched",
    "createExecutionSubmissionCommand"
  );

  if (attempt.dispatchedAt === undefined) {
    throw new TypeError("A dispatched submission attempt must retain dispatchedAt.");
  }

  const providerCode = requireNonEmptyText(
    attempt.providerCode ?? "",
    "attempt.providerCode"
  );
  const liveControlEvaluatedAt = requireIso8601Timestamp(
    attempt.liveControlEvaluatedAt ?? "",
    "attempt.liveControlEvaluatedAt"
  );
  const preTradeEvaluatedAt = requireIso8601Timestamp(
    attempt.preTradeEvaluatedAt ?? "",
    "attempt.preTradeEvaluatedAt"
  );
  const providerReadinessEvaluatedAt = requireIso8601Timestamp(
    attempt.providerReadinessEvaluatedAt ?? "",
    "attempt.providerReadinessEvaluatedAt"
  );
  const providerCompatibilityEvaluatedAt = requireIso8601Timestamp(
    attempt.providerCompatibilityEvaluatedAt ?? "",
    "attempt.providerCompatibilityEvaluatedAt"
  );
  const normalizedDispatchedAt = requireWithinIntentWindow(
    intent,
    attempt.dispatchedAt,
    "attempt.dispatchedAt"
  );
  const dispatchedAtMs = iso8601TimestampMs(
    normalizedDispatchedAt,
    "attempt.dispatchedAt"
  );

  if (
    iso8601TimestampMs(
      liveControlEvaluatedAt,
      "attempt.liveControlEvaluatedAt"
    ) !== dispatchedAtMs ||
    iso8601TimestampMs(
      preTradeEvaluatedAt,
      "attempt.preTradeEvaluatedAt"
    ) !== dispatchedAtMs ||
    iso8601TimestampMs(
      providerReadinessEvaluatedAt,
      "attempt.providerReadinessEvaluatedAt"
    ) !== dispatchedAtMs ||
    iso8601TimestampMs(
      providerCompatibilityEvaluatedAt,
      "attempt.providerCompatibilityEvaluatedAt"
    ) !== dispatchedAtMs
  ) {
    throw new TypeError(
      "Dispatched attempt safety evaluations must match the dispatch timestamp."
    );
  }

  if (
    !Array.isArray(attempt.liveControlReferences) ||
    attempt.liveControlReferences.length !== 4
  ) {
    throw new TypeError(
      "Dispatched attempt must retain all four live execution control references."
    );
  }

  if (
    !Array.isArray(attempt.preTradeEvidenceReferences) ||
    attempt.preTradeEvidenceReferences.length < 3
  ) {
    throw new TypeError(
      "Dispatched attempt must retain required pre-trade evidence references."
    );
  }

  const controlReferences = attempt.liveControlReferences.map(
    (reference, index) =>
      requireNonEmptyText(reference, `attempt.liveControlReferences[${index}]`)
  );
  const preTradeEvidenceReferences = attempt.preTradeEvidenceReferences.map(
    (reference, index) =>
      requireNonEmptyText(
        reference,
        `attempt.preTradeEvidenceReferences[${index}]`
      )
  );
  const brokerConnectionLastSuccessfulSyncAt = requireIso8601Timestamp(
    attempt.preTradeBrokerConnectionLastSuccessfulSyncAt ?? "",
    "attempt.preTradeBrokerConnectionLastSuccessfulSyncAt"
  );
  const maxBrokerConnectionSyncAgeSeconds = requireNonNegativeSafeInteger(
    attempt.preTradeMaxBrokerConnectionSyncAgeSeconds ?? Number.NaN,
    "attempt.preTradeMaxBrokerConnectionSyncAgeSeconds"
  );
  const brokerSyncAgeSeconds =
    (dispatchedAtMs -
      iso8601TimestampMs(
        brokerConnectionLastSuccessfulSyncAt,
        "attempt.preTradeBrokerConnectionLastSuccessfulSyncAt"
      )) /
    1000;

  if (brokerSyncAgeSeconds < 0) {
    throw new TypeError(
      "Dispatched attempt broker sync evidence cannot be later than dispatchedAt."
    );
  }

  if (brokerSyncAgeSeconds > maxBrokerConnectionSyncAgeSeconds) {
    throw new TypeError(
      "Dispatched attempt broker sync evidence is stale for its recorded pre-trade policy."
    );
  }

  const providerReadinessPolicyReference = requireNonEmptyText(
    attempt.providerReadinessPolicyReference ?? "",
    "attempt.providerReadinessPolicyReference"
  );
  const providerReadinessEnvironmentEvidenceReference = requireNonEmptyText(
    attempt.providerReadinessEnvironmentEvidenceReference ?? "",
    "attempt.providerReadinessEnvironmentEvidenceReference"
  );
  const providerReadinessStaticIpRequiredForOrderMutation =
    attempt.providerReadinessStaticIpRequiredForOrderMutation;

  if (
    typeof providerReadinessStaticIpRequiredForOrderMutation !== "boolean"
  ) {
    throw new TypeError(
      "Dispatched attempt must retain whether provider static IP is required for order mutation."
    );
  }

  const providerReadinessStaticIpEvidenceReference = requireOptionalText(
    attempt.providerReadinessStaticIpEvidenceReference,
    "attempt.providerReadinessStaticIpEvidenceReference"
  );
  const providerReadinessOutboundStaticIp = requireOptionalText(
    attempt.providerReadinessOutboundStaticIp,
    "attempt.providerReadinessOutboundStaticIp"
  );
  const providerReadinessMatchedRegisteredStaticIp = requireOptionalText(
    attempt.providerReadinessMatchedRegisteredStaticIp,
    "attempt.providerReadinessMatchedRegisteredStaticIp"
  );

  if (
    providerReadinessStaticIpRequiredForOrderMutation &&
    (
      providerReadinessStaticIpEvidenceReference === undefined ||
      providerReadinessOutboundStaticIp === undefined ||
      providerReadinessMatchedRegisteredStaticIp === undefined
    )
  ) {
    throw new TypeError(
      "Dispatched attempt must retain static-IP proof required by provider readiness policy."
    );
  }

  if (
    providerReadinessOutboundStaticIp !== undefined &&
    providerReadinessMatchedRegisteredStaticIp !== undefined &&
    providerReadinessOutboundStaticIp !== providerReadinessMatchedRegisteredStaticIp
  ) {
    throw new TypeError(
      "Dispatched attempt outbound static IP must match its registered static-IP evidence."
    );
  }

  const providerCompatibilityPolicyReference = requireNonEmptyText(
    attempt.providerCompatibilityPolicyReference ?? "",
    "attempt.providerCompatibilityPolicyReference"
  );
  const providerCompatibilityReference = requireNonEmptyText(
    attempt.providerCompatibilityReference ?? "",
    "attempt.providerCompatibilityReference"
  );
  const providerInstrumentReference = requireNonEmptyText(
    attempt.providerInstrumentReference ?? "",
    "attempt.providerInstrumentReference"
  );
  const providerMarketCode = requireOptionalText(
    attempt.providerMarketCode,
    "attempt.providerMarketCode"
  );
  const providerOrderTypeCode = requireNonEmptyText(
    attempt.providerOrderTypeCode ?? "",
    "attempt.providerOrderTypeCode"
  );
  const providerProductCode = requireNonEmptyText(
    attempt.providerProductCode ?? "",
    "attempt.providerProductCode"
  );
  const providerValidityCode = requireNonEmptyText(
    attempt.providerValidityCode ?? "",
    "attempt.providerValidityCode"
  );
  const providerInstrumentEvidenceReference = requireNonEmptyText(
    attempt.providerInstrumentEvidenceReference ?? "",
    "attempt.providerInstrumentEvidenceReference"
  );
  const providerInstrumentEvidenceObservedAt = requireIso8601Timestamp(
    attempt.providerInstrumentEvidenceObservedAt ?? "",
    "attempt.providerInstrumentEvidenceObservedAt"
  );
  const providerInstrumentEvidenceValidUntil = requireIso8601Timestamp(
    attempt.providerInstrumentEvidenceValidUntil ?? "",
    "attempt.providerInstrumentEvidenceValidUntil"
  );
  const providerQuantityStep = requirePositiveSafeInteger(
    attempt.providerQuantityStep ?? Number.NaN,
    "attempt.providerQuantityStep"
  );
  const providerTickSize = requireOptionalPositiveFinite(
    attempt.providerTickSize,
    "attempt.providerTickSize"
  );

  const providerEvidenceObservedAtMs = iso8601TimestampMs(
    providerInstrumentEvidenceObservedAt,
    "attempt.providerInstrumentEvidenceObservedAt"
  );
  const providerEvidenceValidUntilMs = iso8601TimestampMs(
    providerInstrumentEvidenceValidUntil,
    "attempt.providerInstrumentEvidenceValidUntil"
  );
  if (providerEvidenceValidUntilMs <= providerEvidenceObservedAtMs) {
    throw new TypeError(
      "Dispatched attempt provider instrument evidence validUntil must be later than observedAt."
    );
  }
  if (providerEvidenceObservedAtMs > dispatchedAtMs) {
    throw new TypeError(
      "Dispatched attempt provider instrument evidence observedAt cannot be later than dispatchedAt."
    );
  }
  if (dispatchedAtMs >= providerEvidenceValidUntilMs) {
    throw new TypeError(
      "Dispatched attempt provider instrument evidence is expired at dispatch."
    );
  }
  if (attempt.orderSnapshot.quantity % providerQuantityStep !== 0) {
    throw new TypeError(
      "Dispatched attempt provider quantity step does not align with order quantity."
    );
  }

  const hasProviderPrice =
    attempt.orderSnapshot.limitPrice !== undefined ||
    attempt.orderSnapshot.triggerPrice !== undefined;
  if (hasProviderPrice && providerTickSize === undefined) {
    throw new TypeError(
      "Dispatched price-bearing order must retain provider tick-size evidence."
    );
  }
  if (
    providerTickSize !== undefined &&
    attempt.orderSnapshot.limitPrice !== undefined &&
    !isPriceAlignedToTick(attempt.orderSnapshot.limitPrice, providerTickSize)
  ) {
    throw new TypeError(
      "Dispatched attempt provider tick size does not align with limitPrice."
    );
  }
  if (
    providerTickSize !== undefined &&
    attempt.orderSnapshot.triggerPrice !== undefined &&
    !isPriceAlignedToTick(attempt.orderSnapshot.triggerPrice, providerTickSize)
  ) {
    throw new TypeError(
      "Dispatched attempt provider tick size does not align with triggerPrice."
    );
  }

  const durableProviderInstrumentReference =
    attempt.orderSnapshot.instrument.brokerInstrumentId;
  if (
    durableProviderInstrumentReference === undefined ||
    requireNonEmptyText(
      durableProviderInstrumentReference,
      "attempt.orderSnapshot.instrument.brokerInstrumentId"
    ) !== providerInstrumentReference
  ) {
    throw new TypeError(
      "Dispatched attempt provider instrument reference must match the durable canonical order snapshot."
    );
  }

  const expectedProviderCompatibilityReference =
    createProviderOrderCompatibilityReference({
      executionIntentId: attempt.executionIntentId,
      orderDraftVersion: attempt.orderDraftVersion,
      providerCode,
      policyReference: providerCompatibilityPolicyReference,
      providerInstrumentReference,
      ...(providerMarketCode === undefined ? {} : { providerMarketCode }),
      providerOrderTypeCode,
      providerProductCode,
      providerValidityCode,
      instrumentEvidenceReference: providerInstrumentEvidenceReference,
      instrumentEvidenceObservedAt: providerInstrumentEvidenceObservedAt,
      instrumentEvidenceValidUntil: providerInstrumentEvidenceValidUntil,
      quantityStep: providerQuantityStep,
      ...(providerTickSize === undefined ? {} : { tickSize: providerTickSize })
    });

  if (
    providerCompatibilityReference !==
    expectedProviderCompatibilityReference
  ) {
    throw new TypeError(
      "Dispatched attempt provider compatibility reference does not match its durable encoding evidence."
    );
  }

  const referencePrice = attempt.preTradeReferencePrice;
  const estimatedNotional = attempt.preTradeEstimatedNotional;

  if (
    referencePrice === undefined ||
    !Number.isFinite(referencePrice) ||
    referencePrice <= 0
  ) {
    throw new TypeError(
      "Dispatched attempt must retain a positive finite pre-trade reference price."
    );
  }

  if (
    estimatedNotional === undefined ||
    !Number.isFinite(estimatedNotional) ||
    estimatedNotional <= 0
  ) {
    throw new TypeError(
      "Dispatched attempt must retain a positive finite pre-trade estimated notional."
    );
  }

  const executionIntentId = requireNonEmptyText(
    attempt.executionIntentId,
    "executionIntentId"
  );
  const submissionAttemptId = requireNonEmptyText(
    attempt.id,
    "submissionAttemptId"
  );
  const brokerConnectionId = requireNonEmptyText(
    attempt.brokerConnectionId,
    "brokerConnectionId"
  );
  const providerCode = requireNonEmptyText(
    attempt.providerCode ?? "",
    "attempt.providerCode"
  );
  const idempotencyReference = requireNonEmptyText(
    attempt.idempotencyReference,
    "idempotencyReference"
  );

  return {
    executionIntentId,
    submissionAttemptId,
    brokerConnectionId,
    providerCode,
    providerCorrelationReference: createProviderCorrelationReference({
      executionIntentId,
      submissionAttemptId,
      brokerConnectionId,
      providerCode,
      idempotencyReference
    }),
    idempotencyReference,
    providerCode,
    controlReferences,
    preTradePolicyReference: requireNonEmptyText(
      attempt.preTradePolicyReference ?? "",
      "attempt.preTradePolicyReference"
    ),
    preTradeEvidenceReferences,
    brokerConnectionLastSuccessfulSyncAt,
    maxBrokerConnectionSyncAgeSeconds,
    providerReadinessPolicyReference,
    providerReadinessEnvironmentEvidenceReference,
    providerReadinessStaticIpRequiredForOrderMutation,
    ...(providerReadinessStaticIpEvidenceReference === undefined
      ? {}
      : { providerReadinessStaticIpEvidenceReference }),
    ...(providerReadinessOutboundStaticIp === undefined
      ? {}
      : { providerReadinessOutboundStaticIp }),
    ...(providerReadinessMatchedRegisteredStaticIp === undefined
      ? {}
      : { providerReadinessMatchedRegisteredStaticIp }),
    providerCompatibilityPolicyReference,
    providerCompatibilityReference,
    providerInstrumentReference,
    ...(providerMarketCode === undefined ? {} : { providerMarketCode }),
    providerOrderTypeCode,
    providerProductCode,
    providerValidityCode,
    providerInstrumentEvidenceReference,
    providerInstrumentEvidenceObservedAt,
    providerInstrumentEvidenceValidUntil,
    providerQuantityStep,
    ...(providerTickSize === undefined ? {} : { providerTickSize }),
    referencePrice,
    estimatedNotional,
    order: createCanonicalOrderDraft(attempt.orderSnapshot)
  };
}

/**
 * Applies only a normalized authoritative/ambiguous broker outcome to the one
 * dispatched attempt. Acknowledgement is not fill evidence. Unknown outcomes
 * remain non-retry-safe until reconciliation resolves them.
 */
export function applyExecutionSubmissionOutcome(
  intent: ExecutionIntent,
  attempt: ExecutionSubmissionAttempt,
  outcome: ExecutionSubmissionOutcome
): ExecutionSubmissionOutcomeResult {
  if (intent.status !== "submitting") {
    throw new TypeError(
      `applyExecutionSubmissionOutcome is not allowed while execution intent status=${intent.status}.`
    );
  }

  requireAttemptBinding(intent, attempt);
  requireAttemptStatus(attempt, "dispatched", "applyExecutionSubmissionOutcome");

  if (attempt.dispatchedAt === undefined) {
    throw new TypeError("A dispatched submission attempt must retain dispatchedAt.");
  }

  const providerRequestId = requireOptionalText(
    outcome.providerRequestId,
    "providerRequestId"
  );
  const providerOrderId = requireOptionalText(
    outcome.providerOrderId,
    "providerOrderId"
  );

  switch (outcome.status) {
    case "broker_acknowledged": {
      const acknowledgedAt = requireAtOrAfter(
        outcome.acknowledgedAt,
        attempt.dispatchedAt,
        "acknowledgedAt",
        "attempt.dispatchedAt"
      );

      return {
        intent: {
          ...intent,
          status: "broker_acknowledged"
        },
        attempt: {
          ...attempt,
          status: "broker_acknowledged",
          outcomeObservedAt: acknowledgedAt,
          providerOrderId: requireNonEmptyText(
            outcome.providerOrderId,
            "providerOrderId"
          ),
          ...(providerRequestId === undefined ? {} : { providerRequestId })
        }
      };
    }

    case "rejected": {
      const rejectedAt = requireAtOrAfter(
        outcome.rejectedAt,
        attempt.dispatchedAt,
        "rejectedAt",
        "attempt.dispatchedAt"
      );

      return {
        intent: {
          ...intent,
          status: "rejected"
        },
        attempt: {
          ...attempt,
          status: "rejected",
          outcomeObservedAt: rejectedAt,
          rejectionReason: requireNonEmptyText(
            outcome.rejectionReason,
            "rejectionReason"
          ),
          ...(providerOrderId === undefined ? {} : { providerOrderId }),
          ...(providerRequestId === undefined ? {} : { providerRequestId })
        }
      };
    }

    case "unknown_reconciling": {
      const observedAt = requireAtOrAfter(
        outcome.observedAt,
        attempt.dispatchedAt,
        "observedAt",
        "attempt.dispatchedAt"
      );

      return {
        intent: {
          ...intent,
          status: "unknown_reconciling"
        },
        attempt: {
          ...attempt,
          status: "unknown_reconciling",
          outcomeObservedAt: observedAt,
          ...(providerOrderId === undefined ? {} : { providerOrderId }),
          ...(providerRequestId === undefined ? {} : { providerRequestId })
        }
      };
    }

    default:
      throw new TypeError("submission outcome status is not supported.");
  }
}

/**
 * Produces reconciliation evidence only from an ambiguous dispatched attempt.
 * It deliberately exposes the original canonical order and stable idempotency
 * reference rather than requiring a provider order ID that may never have been
 * returned after a timeout.
 */
export function createExecutionSubmissionReconciliationContext(
  intent: ExecutionIntent,
  attempt: ExecutionSubmissionAttempt
): ExecutionSubmissionReconciliationContext {
  if (intent.status !== "unknown_reconciling") {
    throw new TypeError(
      `createExecutionSubmissionReconciliationContext is not allowed while execution intent status=${intent.status}.`
    );
  }

  requireAttemptBinding(intent, attempt);
  requireAttemptStatus(
    attempt,
    "unknown_reconciling",
    "createExecutionSubmissionReconciliationContext"
  );

  if (attempt.dispatchedAt === undefined) {
    throw new TypeError(
      "An unknown submission attempt must retain its original dispatchedAt."
    );
  }

  const executionIntentId = requireNonEmptyText(
    attempt.executionIntentId,
    "executionIntentId"
  );
  const submissionAttemptId = requireNonEmptyText(
    attempt.id,
    "submissionAttemptId"
  );
  const brokerConnectionId = requireNonEmptyText(
    attempt.brokerConnectionId,
    "brokerConnectionId"
  );
  const providerCode = requireNonEmptyText(
    attempt.providerCode ?? "",
    "attempt.providerCode"
  );
  const idempotencyReference = requireNonEmptyText(
    attempt.idempotencyReference,
    "idempotencyReference"
  );

  return {
    executionIntentId,
    submissionAttemptId,
    brokerConnectionId,
    providerCode,
    providerCorrelationReference: createProviderCorrelationReference({
      executionIntentId,
      submissionAttemptId,
      brokerConnectionId,
      providerCode,
      idempotencyReference
    }),
    idempotencyReference,
    order: createCanonicalOrderDraft(attempt.orderSnapshot),
    submittedAt: requireIso8601Timestamp(
      attempt.dispatchedAt,
      "attempt.dispatchedAt"
    ),
    ...(attempt.providerOrderId === undefined
      ? {}
      : {
          providerOrderId: requireNonEmptyText(
            attempt.providerOrderId,
            "providerOrderId"
          )
        }),
    ...(attempt.providerRequestId === undefined
      ? {}
      : {
          providerRequestId: requireNonEmptyText(
            attempt.providerRequestId,
            "providerRequestId"
          )
        })
  };
}

function requireReconciliationCheckedAt(
  attempt: ExecutionSubmissionAttempt,
  checkedAt: string
): string {
  const lowerBound =
    attempt.lastReconciledAt ??
    attempt.outcomeObservedAt ??
    attempt.dispatchedAt;

  if (lowerBound === undefined) {
    throw new TypeError(
      "An unknown submission attempt must retain dispatch/outcome timing evidence."
    );
  }

  return requireAtOrAfter(
    checkedAt,
    lowerBound,
    "checkedAt",
    attempt.lastReconciledAt === undefined
      ? attempt.outcomeObservedAt === undefined
        ? "attempt.dispatchedAt"
        : "attempt.outcomeObservedAt"
      : "attempt.lastReconciledAt"
  );
}

function requireProviderIdentityConsistency(
  existing: string | undefined,
  next: string | undefined,
  name: string
): string | undefined {
  const normalizedExisting = requireOptionalText(existing, `attempt.${name}`);
  const normalizedNext = requireOptionalText(next, name);

  if (
    normalizedExisting !== undefined &&
    normalizedNext !== undefined &&
    normalizedExisting !== normalizedNext
  ) {
    throw new TypeError(
      `${name} conflicts with provider identity already recorded on the submission attempt.`
    );
  }

  return normalizedNext ?? normalizedExisting;
}

function normalizeConflictCandidateProviderOrderIds(
  values: readonly string[]
): readonly string[] {
  if (!Array.isArray(values) || values.length === 0) {
    throw new TypeError(
      "candidateProviderOrderIds must contain at least one provider order ID."
    );
  }

  const normalized = values.map((value, index) =>
    requireNonEmptyText(value, `candidateProviderOrderIds[${index}]`)
  );

  return [...new Set(normalized)];
}

/**
 * Applies a reconciliation result only while both the intent and durable
 * submission attempt remain unknown. still_unknown/conflict never re-open
 * submission; matched resolves to an explicit normalized broker state.
 */
export function applyExecutionSubmissionReconciliationOutcome(
  intent: ExecutionIntent,
  attempt: ExecutionSubmissionAttempt,
  outcome: ExecutionSubmissionReconciliationOutcome
): ExecutionSubmissionOutcomeResult {
  if (intent.status !== "unknown_reconciling") {
    throw new TypeError(
      `applyExecutionSubmissionReconciliationOutcome is not allowed while execution intent status=${intent.status}.`
    );
  }

  requireAttemptBinding(intent, attempt);
  requireAttemptStatus(
    attempt,
    "unknown_reconciling",
    "applyExecutionSubmissionReconciliationOutcome"
  );

  const checkedAt = requireReconciliationCheckedAt(
    attempt,
    outcome.checkedAt
  );

  switch (outcome.resolution) {
    case "still_unknown":
      return {
        intent,
        attempt: {
          ...attempt,
          lastReconciledAt: checkedAt
        }
      };

    case "conflict": {
      const candidateProviderOrderIds =
        normalizeConflictCandidateProviderOrderIds(
          outcome.candidateProviderOrderIds
        );

      return {
        intent,
        attempt: {
          ...attempt,
          lastReconciledAt: checkedAt,
          lastConflictReason: requireNonEmptyText(
            outcome.conflictReason,
            "conflictReason"
          ),
          lastConflictCandidateProviderOrderIds:
            candidateProviderOrderIds
        }
      };
    }

    case "matched": {
      const normalizedStatus = requireReconciledExecutionStatus(
        outcome.normalizedStatus
      );
      const providerOrderId = requireNonEmptyText(
        outcome.providerOrderId,
        "providerOrderId"
      );
      const consistentProviderOrderId =
        requireProviderIdentityConsistency(
          attempt.providerOrderId,
          providerOrderId,
          "providerOrderId"
        ) ?? providerOrderId;
      const providerRequestId = requireProviderIdentityConsistency(
        attempt.providerRequestId,
        outcome.providerRequestId,
        "providerRequestId"
      );

      if (outcome.normalizedStatus === "rejected") {
        const rejectionReason = requireNonEmptyText(
          outcome.rejectionReason,
          "rejectionReason"
        );

        return {
          intent: {
            ...intent,
            status: "rejected"
          },
          attempt: {
            ...attempt,
            status: "rejected",
            lastReconciledAt: checkedAt,
            providerOrderId: consistentProviderOrderId,
            ...(providerRequestId === undefined
              ? {}
              : { providerRequestId }),
            rejectionReason
          }
        };
      }

      return {
        intent: {
          ...intent,
          status: normalizedStatus
        },
        attempt: {
          ...attempt,
          status: "broker_acknowledged",
          lastReconciledAt: checkedAt,
          providerOrderId: consistentProviderOrderId,
          ...(providerRequestId === undefined
            ? {}
            : { providerRequestId })
        }
      };
    }

    default:
      throw new TypeError("reconciliation resolution is not supported.");
  }
}
