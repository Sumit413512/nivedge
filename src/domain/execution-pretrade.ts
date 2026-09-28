import {
  brokerCapabilities,
  createCanonicalInstrumentRef,
  type BrokerConnectionSummary,
  type CanonicalInstrumentRef
} from "./broker";
import {
  createCanonicalOrderDraft,
  type ExecutionIntent
} from "./execution";
import type { OpportunityVersionRef } from "./opportunity";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "./validation";

export const preTradeMarketStates = [
  "open",
  "pre_open",
  "closed",
  "halted",
  "unknown"
] as const;

export type PreTradeMarketState = (typeof preTradeMarketStates)[number];

export interface MarketReferenceEvidence {
  readonly instrument: CanonicalInstrumentRef;
  readonly price: number;
  readonly observedAt: string;
  readonly marketState: PreTradeMarketState;
  readonly sourceReference: string;
}

export interface MarginEstimateEvidence {
  readonly brokerConnectionId: string;
  readonly requiredAmount: number;
  readonly availableAmount: number;
  readonly observedAt: string;
  readonly sourceReference: string;
}

export interface RiskAcknowledgementEvidence {
  readonly executionIntentId: string;
  readonly userId: string;
  readonly orderDraftVersion: number;
  readonly acknowledgedAt: string;
  readonly acknowledgementReference: string;
  readonly disclosureVersionReference: string;
}

export interface PreTradeSafetyPolicy {
  readonly policyReference: string;
  readonly maxBrokerConnectionSyncAgeSeconds: number;
  readonly maxMarketReferenceAgeSeconds: number;
  readonly maxMarginEvidenceAgeSeconds: number;
  readonly maxQuantity: number;
  readonly maxEstimatedNotional: number;
  readonly maxOrderPriceDeviationBps: number;
  readonly allowedMarketStates: readonly PreTradeMarketState[];
  readonly marginEvidenceRequirement: "required" | "optional";
}

export interface PreTradeSafetyEvaluationInput {
  readonly intent: ExecutionIntent;
  readonly opportunity: OpportunityVersionRef;
  readonly brokerConnection: BrokerConnectionSummary;
  readonly providerCode: string;
  readonly marketReference: MarketReferenceEvidence;
  readonly riskAcknowledgement?: RiskAcknowledgementEvidence;
  readonly marginEstimate?: MarginEstimateEvidence;
  readonly policy: PreTradeSafetyPolicy;
  readonly evaluatedAt: string;
}

export const preTradeBlockCodes = [
  "execution_intent_expired",
  "opportunity_not_published",
  "opportunity_not_live",
  "opportunity_publication_missing",
  "opportunity_validity_missing",
  "opportunity_expired",
  "broker_not_active",
  "broker_reauthorization_required",
  "broker_connection_sync_missing",
  "broker_connection_sync_stale",
  "order_place_capability_missing",
  "market_state_not_allowed",
  "market_reference_stale",
  "quantity_limit_exceeded",
  "notional_limit_exceeded",
  "order_price_deviation_exceeded",
  "risk_acknowledgement_missing",
  "margin_evidence_missing",
  "margin_evidence_stale",
  "insufficient_margin"
] as const;

export type PreTradeBlockCode = (typeof preTradeBlockCodes)[number];

export interface PreTradeBlocker {
  readonly code: PreTradeBlockCode;
  readonly message: string;
}

export type PreTradeSafetyEvaluation =
  | {
      readonly allowed: true;
      readonly executionIntentId: string;
      readonly userId: string;
      readonly providerCode: string;
      readonly brokerConnectionId: string;
      readonly opportunityVersionId: string;
      readonly orderDraftVersion: number;
      readonly evaluatedAt: string;
      readonly policyReference: string;
      readonly brokerConnectionLastSuccessfulSyncAt: string;
      readonly maxBrokerConnectionSyncAgeSeconds: number;
      readonly referencePrice: number;
      readonly estimatedNotional: number;
      readonly maxObservedOrderPriceDeviationBps: number;
      readonly evidenceReferences: readonly string[];
    }
  | {
      readonly allowed: false;
      readonly evaluatedAt: string;
      readonly blockers: readonly PreTradeBlocker[];
    };

export type PreTradeSafetyPermit = Extract<
  PreTradeSafetyEvaluation,
  { readonly allowed: true }
>;

export class PreTradeBlockedError extends Error {
  readonly blockers: readonly PreTradeBlocker[];

  constructor(blockers: readonly PreTradeBlocker[]) {
    super(
      `Pre-trade safety blocked live submission: ${blockers
        .map((blocker) => blocker.code)
        .join(", ")}.`
    );
    this.name = "PreTradeBlockedError";
    this.blockers = blockers;
  }
}

function requireFiniteNonNegative(
  value: number,
  name: string
): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new TypeError(`${name} must be a finite non-negative number.`);
  }
  return value;
}

function requireFinitePositive(
  value: number,
  name: string
): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new TypeError(`${name} must be a finite number greater than zero.`);
  }
  return value;
}

function requirePositiveSafeInteger(
  value: number,
  name: string
): number {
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

function requireNotFuture(
  value: string,
  evaluatedAt: string,
  name: string
): string {
  const normalized = requireIso8601Timestamp(value, name);
  if (
    iso8601TimestampMs(normalized, name) >
    iso8601TimestampMs(evaluatedAt, "evaluatedAt")
  ) {
    throw new TypeError(`${name} cannot be later than evaluatedAt.`);
  }
  return normalized;
}

function ageSeconds(
  earlier: string,
  later: string,
  earlierName: string
): number {
  return (
    iso8601TimestampMs(later, "evaluatedAt") -
    iso8601TimestampMs(earlier, earlierName)
  ) / 1000;
}

function requireMatchingInstrument(
  actual: CanonicalInstrumentRef,
  expected: CanonicalInstrumentRef,
  name: string
): void {
  const normalizedActual = createCanonicalInstrumentRef(actual);
  const normalizedExpected = createCanonicalInstrumentRef(expected);

  if (
    normalizedActual.market !== normalizedExpected.market ||
    normalizedActual.instrumentId !== normalizedExpected.instrumentId
  ) {
    throw new TypeError(
      `${name} does not match the execution intent canonical instrument.`
    );
  }
}

function normalizeAllowedMarketStates(
  values: readonly PreTradeMarketState[]
): readonly PreTradeMarketState[] {
  if (!Array.isArray(values) || values.length === 0) {
    throw new TypeError("policy.allowedMarketStates must contain at least one state.");
  }

  const normalized = values.map((value, index) => {
    if (!(preTradeMarketStates as readonly string[]).includes(value)) {
      throw new TypeError(
        `policy.allowedMarketStates[${index}] is not supported.`
      );
    }
    return value;
  });

  return [...new Set(normalized)];
}

function validatePolicy(
  policy: PreTradeSafetyPolicy
): {
  readonly policyReference: string;
  readonly maxBrokerConnectionSyncAgeSeconds: number;
  readonly maxMarketReferenceAgeSeconds: number;
  readonly maxMarginEvidenceAgeSeconds: number;
  readonly maxQuantity: number;
  readonly maxEstimatedNotional: number;
  readonly maxOrderPriceDeviationBps: number;
  readonly allowedMarketStates: readonly PreTradeMarketState[];
  readonly marginEvidenceRequirement: "required" | "optional";
} {
  if (
    policy.marginEvidenceRequirement !== "required" &&
    policy.marginEvidenceRequirement !== "optional"
  ) {
    throw new TypeError("policy.marginEvidenceRequirement is not supported.");
  }

  return {
    policyReference: requireNonEmptyText(
      policy.policyReference,
      "policy.policyReference"
    ),
    maxBrokerConnectionSyncAgeSeconds: requireNonNegativeSafeInteger(
      policy.maxBrokerConnectionSyncAgeSeconds,
      "policy.maxBrokerConnectionSyncAgeSeconds"
    ),
    maxMarketReferenceAgeSeconds: requireNonNegativeSafeInteger(
      policy.maxMarketReferenceAgeSeconds,
      "policy.maxMarketReferenceAgeSeconds"
    ),
    maxMarginEvidenceAgeSeconds: requireNonNegativeSafeInteger(
      policy.maxMarginEvidenceAgeSeconds,
      "policy.maxMarginEvidenceAgeSeconds"
    ),
    maxQuantity: requirePositiveSafeInteger(
      policy.maxQuantity,
      "policy.maxQuantity"
    ),
    maxEstimatedNotional: requireFinitePositive(
      policy.maxEstimatedNotional,
      "policy.maxEstimatedNotional"
    ),
    maxOrderPriceDeviationBps: requireFiniteNonNegative(
      policy.maxOrderPriceDeviationBps,
      "policy.maxOrderPriceDeviationBps"
    ),
    allowedMarketStates: normalizeAllowedMarketStates(
      policy.allowedMarketStates
    ),
    marginEvidenceRequirement: policy.marginEvidenceRequirement
  };
}

function maximumOrderPriceDeviationBps(
  intent: ExecutionIntent,
  referencePrice: number
): number {
  const order = createCanonicalOrderDraft(intent.orderDraft);
  const explicitPrices = [
    order.limitPrice,
    order.triggerPrice
  ].filter((value): value is number => value !== undefined);

  if (explicitPrices.length === 0) return 0;

  return Math.max(
    ...explicitPrices.map(
      (price) => Math.abs(price - referencePrice) / referencePrice * 10_000
    )
  );
}

function appendBlocker(
  blockers: PreTradeBlocker[],
  code: PreTradeBlockCode,
  message: string
): void {
  blockers.push({ code, message });
}

/**
 * Evaluates provider-neutral safety evidence for a live order. Expected policy
 * denials are returned as structured blockers; malformed or cross-resource
 * evidence throws instead of being treated as a normal business denial.
 */
export function evaluatePreTradeSafety(
  input: PreTradeSafetyEvaluationInput
): PreTradeSafetyEvaluation {
  const evaluatedAt = requireIso8601Timestamp(
    input.evaluatedAt,
    "evaluatedAt"
  );
  const providerCode = requireNonEmptyText(input.providerCode, "providerCode");
  const policy = validatePolicy(input.policy);
  const order = createCanonicalOrderDraft(input.intent.orderDraft);

  requireNonEmptyText(input.intent.id, "intent.id");
  requireNonEmptyText(input.intent.userId, "intent.userId");
  requirePositiveSafeInteger(
    input.intent.orderDraftVersion,
    "intent.orderDraftVersion"
  );

  const intentCreatedAt = requireIso8601Timestamp(
    input.intent.createdAt,
    "intent.createdAt"
  );
  const intentExpiresAt = requireIso8601Timestamp(
    input.intent.expiresAt,
    "intent.expiresAt"
  );
  const evaluatedAtMs = iso8601TimestampMs(evaluatedAt, "evaluatedAt");
  const intentCreatedAtMs = iso8601TimestampMs(
    intentCreatedAt,
    "intent.createdAt"
  );
  const intentExpiresAtMs = iso8601TimestampMs(
    intentExpiresAt,
    "intent.expiresAt"
  );

  if (intentExpiresAtMs <= intentCreatedAtMs) {
    throw new TypeError("intent.expiresAt must be later than intent.createdAt.");
  }

  if (evaluatedAtMs < intentCreatedAtMs) {
    throw new TypeError("evaluatedAt cannot be earlier than intent.createdAt.");
  }

  if (input.opportunity.versionId !== input.intent.opportunityVersionId) {
    throw new TypeError(
      "Opportunity version does not match the execution intent opportunityVersionId."
    );
  }

  requirePositiveSafeInteger(
    input.opportunity.versionNumber,
    "opportunity.versionNumber"
  );
  requireMatchingInstrument(
    input.opportunity.instrument,
    order.instrument,
    "opportunity.instrument"
  );

  if (input.brokerConnection.id !== input.intent.brokerConnectionId) {
    throw new TypeError(
      "Broker connection does not match the execution intent brokerConnectionId."
    );
  }

  if (input.brokerConnection.brokerCode !== providerCode) {
    throw new TypeError(
      "Broker connection brokerCode does not match the requested providerCode."
    );
  }

  if (!Array.isArray(input.brokerConnection.capabilities)) {
    throw new TypeError("brokerConnection.capabilities must be an array.");
  }

  for (const [index, capability] of input.brokerConnection.capabilities.entries()) {
    if (!(brokerCapabilities as readonly string[]).includes(capability)) {
      throw new TypeError(
        `brokerConnection.capabilities[${index}] is not supported.`
      );
    }
  }

  requireMatchingInstrument(
    input.marketReference.instrument,
    order.instrument,
    "marketReference.instrument"
  );

  const referencePrice = requireFinitePositive(
    input.marketReference.price,
    "marketReference.price"
  );
  const marketObservedAt = requireNotFuture(
    input.marketReference.observedAt,
    evaluatedAt,
    "marketReference.observedAt"
  );
  const marketSourceReference = requireNonEmptyText(
    input.marketReference.sourceReference,
    "marketReference.sourceReference"
  );

  if (
    !(preTradeMarketStates as readonly string[]).includes(
      input.marketReference.marketState
    )
  ) {
    throw new TypeError("marketReference.marketState is not supported.");
  }

  const blockers: PreTradeBlocker[] = [];

  if (evaluatedAtMs >= intentExpiresAtMs) {
    appendBlocker(
      blockers,
      "execution_intent_expired",
      "Execution intent has expired at the pre-trade evaluation time."
    );
  }

  if (input.opportunity.status !== "published") {
    appendBlocker(
      blockers,
      "opportunity_not_published",
      `Opportunity status is ${input.opportunity.status}, not published.`
    );
  }

  if (input.opportunity.executionMode !== "live") {
    appendBlocker(
      blockers,
      "opportunity_not_live",
      `Opportunity executionMode is ${input.opportunity.executionMode}, not live.`
    );
  }

  let opportunityPublishedAt: string | undefined;
  if (input.opportunity.publishedAt === undefined) {
    appendBlocker(
      blockers,
      "opportunity_publication_missing",
      "Published opportunity is missing publishedAt evidence."
    );
  } else {
    opportunityPublishedAt = requireNotFuture(
      input.opportunity.publishedAt,
      evaluatedAt,
      "opportunity.publishedAt"
    );
  }

  let opportunityValidUntil: string | undefined;
  if (input.opportunity.validUntil === undefined) {
    appendBlocker(
      blockers,
      "opportunity_validity_missing",
      "Live opportunity is missing validUntil evidence."
    );
  } else {
    opportunityValidUntil = requireIso8601Timestamp(
      input.opportunity.validUntil,
      "opportunity.validUntil"
    );
    if (
      iso8601TimestampMs(evaluatedAt, "evaluatedAt") >=
      iso8601TimestampMs(opportunityValidUntil, "opportunity.validUntil")
    ) {
      appendBlocker(
        blockers,
        "opportunity_expired",
        "Opportunity validity has expired at the pre-trade evaluation time."
      );
    }
  }

  if (
    opportunityPublishedAt !== undefined &&
    opportunityValidUntil !== undefined &&
    iso8601TimestampMs(opportunityValidUntil, "opportunity.validUntil") <=
      iso8601TimestampMs(opportunityPublishedAt, "opportunity.publishedAt")
  ) {
    throw new TypeError(
      "opportunity.validUntil must be later than opportunity.publishedAt."
    );
  }

  if (input.brokerConnection.status !== "active") {
    appendBlocker(
      blockers,
      "broker_not_active",
      `Broker connection status is ${input.brokerConnection.status}, not active.`
    );
  }

  if (input.brokerConnection.requiresReauthorization) {
    appendBlocker(
      blockers,
      "broker_reauthorization_required",
      "Broker connection requires reauthorization."
    );
  }

  if (!input.brokerConnection.capabilities.includes("order_place")) {
    appendBlocker(
      blockers,
      "order_place_capability_missing",
      "Broker connection does not currently expose order_place capability."
    );
  }

  let brokerConnectionLastSuccessfulSyncAt: string | undefined;
  if (input.brokerConnection.lastSuccessfulSyncAt === undefined) {
    appendBlocker(
      blockers,
      "broker_connection_sync_missing",
      "Broker connection is missing recent successful sync evidence."
    );
  } else {
    brokerConnectionLastSuccessfulSyncAt = requireNotFuture(
      input.brokerConnection.lastSuccessfulSyncAt,
      evaluatedAt,
      "brokerConnection.lastSuccessfulSyncAt"
    );

    if (
      ageSeconds(
        brokerConnectionLastSuccessfulSyncAt,
        evaluatedAt,
        "brokerConnection.lastSuccessfulSyncAt"
      ) > policy.maxBrokerConnectionSyncAgeSeconds
    ) {
      appendBlocker(
        blockers,
        "broker_connection_sync_stale",
        "Broker connection sync evidence is older than the active policy allows."
      );
    }
  }

  if (!policy.allowedMarketStates.includes(input.marketReference.marketState)) {
    appendBlocker(
      blockers,
      "market_state_not_allowed",
      `Market state ${input.marketReference.marketState} is not allowed by the active pre-trade policy.`
    );
  }

  if (
    ageSeconds(
      marketObservedAt,
      evaluatedAt,
      "marketReference.observedAt"
    ) > policy.maxMarketReferenceAgeSeconds
  ) {
    appendBlocker(
      blockers,
      "market_reference_stale",
      "Market reference evidence is older than the active policy allows."
    );
  }

  if (order.quantity > policy.maxQuantity) {
    appendBlocker(
      blockers,
      "quantity_limit_exceeded",
      `Order quantity ${order.quantity} exceeds the active policy maximum.`
    );
  }

  const estimatedNotional = order.quantity * referencePrice;
  if (!Number.isFinite(estimatedNotional) || estimatedNotional <= 0) {
    throw new TypeError(
      "Estimated notional derived from quantity and reference price is invalid."
    );
  }

  if (estimatedNotional > policy.maxEstimatedNotional) {
    appendBlocker(
      blockers,
      "notional_limit_exceeded",
      "Estimated order notional exceeds the active policy maximum."
    );
  }

  const maxObservedOrderPriceDeviationBps =
    maximumOrderPriceDeviationBps(input.intent, referencePrice);

  if (
    maxObservedOrderPriceDeviationBps >
    policy.maxOrderPriceDeviationBps
  ) {
    appendBlocker(
      blockers,
      "order_price_deviation_exceeded",
      "Limit/trigger price deviation from the supplied market reference exceeds policy tolerance."
    );
  }

  let riskAcknowledgementReference: string | undefined;
  let riskDisclosureVersionReference: string | undefined;

  if (input.riskAcknowledgement === undefined) {
    appendBlocker(
      blockers,
      "risk_acknowledgement_missing",
      "Live execution requires explicit risk acknowledgement evidence."
    );
  } else {
    if (
      input.riskAcknowledgement.executionIntentId !== input.intent.id ||
      input.riskAcknowledgement.userId !== input.intent.userId ||
      input.riskAcknowledgement.orderDraftVersion !==
        input.intent.orderDraftVersion
    ) {
      throw new TypeError(
        "Risk acknowledgement does not match the exact intent/user/order-draft version."
      );
    }

    const acknowledgedAt = requireNotFuture(
      input.riskAcknowledgement.acknowledgedAt,
      evaluatedAt,
      "riskAcknowledgement.acknowledgedAt"
    );

    if (
      iso8601TimestampMs(acknowledgedAt, "riskAcknowledgement.acknowledgedAt") <
      iso8601TimestampMs(input.intent.createdAt, "intent.createdAt")
    ) {
      throw new TypeError(
        "riskAcknowledgement.acknowledgedAt cannot be earlier than intent.createdAt."
      );
    }

    if (
      iso8601TimestampMs(acknowledgedAt, "riskAcknowledgement.acknowledgedAt") >=
      iso8601TimestampMs(input.intent.expiresAt, "intent.expiresAt")
    ) {
      throw new TypeError(
        "riskAcknowledgement.acknowledgedAt must be earlier than intent.expiresAt."
      );
    }

    riskAcknowledgementReference = requireNonEmptyText(
      input.riskAcknowledgement.acknowledgementReference,
      "riskAcknowledgement.acknowledgementReference"
    );
    riskDisclosureVersionReference = requireNonEmptyText(
      input.riskAcknowledgement.disclosureVersionReference,
      "riskAcknowledgement.disclosureVersionReference"
    );
  }

  let marginSourceReference: string | undefined;
  if (input.marginEstimate === undefined) {
    if (policy.marginEvidenceRequirement === "required") {
      appendBlocker(
        blockers,
        "margin_evidence_missing",
        "Active pre-trade policy requires current margin/funds evidence."
      );
    }
  } else {
    if (
      input.marginEstimate.brokerConnectionId !==
      input.intent.brokerConnectionId
    ) {
      throw new TypeError(
        "Margin estimate does not match the execution intent brokerConnectionId."
      );
    }

    const requiredAmount = requireFiniteNonNegative(
      input.marginEstimate.requiredAmount,
      "marginEstimate.requiredAmount"
    );
    const availableAmount = requireFiniteNonNegative(
      input.marginEstimate.availableAmount,
      "marginEstimate.availableAmount"
    );
    const marginObservedAt = requireNotFuture(
      input.marginEstimate.observedAt,
      evaluatedAt,
      "marginEstimate.observedAt"
    );
    marginSourceReference = requireNonEmptyText(
      input.marginEstimate.sourceReference,
      "marginEstimate.sourceReference"
    );

    if (
      ageSeconds(
        marginObservedAt,
        evaluatedAt,
        "marginEstimate.observedAt"
      ) > policy.maxMarginEvidenceAgeSeconds
    ) {
      appendBlocker(
        blockers,
        "margin_evidence_stale",
        "Margin/funds evidence is older than the active policy allows."
      );
    }

    if (availableAmount < requiredAmount) {
      appendBlocker(
        blockers,
        "insufficient_margin",
        "Available margin/funds are below the supplied required amount."
      );
    }
  }

  if (blockers.length > 0) {
    return {
      allowed: false,
      evaluatedAt,
      blockers
    };
  }

  const evidenceReferences = [
    marketSourceReference,
    riskAcknowledgementReference!,
    riskDisclosureVersionReference!,
    ...(marginSourceReference === undefined ? [] : [marginSourceReference])
  ];

  return {
    allowed: true,
    executionIntentId: requireNonEmptyText(input.intent.id, "intent.id"),
    userId: requireNonEmptyText(input.intent.userId, "intent.userId"),
    providerCode,
    brokerConnectionId: requireNonEmptyText(
      input.intent.brokerConnectionId,
      "intent.brokerConnectionId"
    ),
    opportunityVersionId: requireNonEmptyText(
      input.intent.opportunityVersionId,
      "intent.opportunityVersionId"
    ),
    orderDraftVersion: requirePositiveSafeInteger(
      input.intent.orderDraftVersion,
      "intent.orderDraftVersion"
    ),
    evaluatedAt,
    policyReference: policy.policyReference,
    brokerConnectionLastSuccessfulSyncAt: brokerConnectionLastSuccessfulSyncAt!,
    maxBrokerConnectionSyncAgeSeconds:
      policy.maxBrokerConnectionSyncAgeSeconds,
    referencePrice,
    estimatedNotional,
    maxObservedOrderPriceDeviationBps,
    evidenceReferences
  };
}

export function requirePreTradeSafetyForLiveSubmission(
  input: PreTradeSafetyEvaluationInput
): PreTradeSafetyPermit {
  if (input.intent.status !== "submitting") {
    throw new TypeError(
      `Final pre-trade enforcement requires intent status=submitting, received ${input.intent.status}.`
    );
  }

  const evaluation = evaluatePreTradeSafety(input);
  if (!evaluation.allowed) {
    throw new PreTradeBlockedError(evaluation.blockers);
  }
  return evaluation;
}
