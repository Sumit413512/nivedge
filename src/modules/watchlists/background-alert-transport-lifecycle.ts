/// <reference types="node" />
import { createHash } from "node:crypto";
import type { BackgroundAlertDeliveryIntent } from "./background-alert-evaluation";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText,
} from "../../domain/validation";

export const backgroundAlertTransportChannels = [
  "web_push",
  "email",
  "sms",
] as const;

export type BackgroundAlertTransportChannel =
  (typeof backgroundAlertTransportChannels)[number];

export interface BackgroundAlertTransportPolicy {
  readonly policyReference: string;
  readonly maxAttempts: number;
  readonly baseRetryDelaySeconds: number;
  readonly maxRetryDelaySeconds: number;
}

export interface BackgroundAlertChannelPermit {
  readonly permitVersion: "nivedge-background-alert-channel-permit-v1";
  readonly permitReference: string;
  readonly accountScopeReference: string;
  readonly deliveryIntentReference: string;
  readonly channel: BackgroundAlertTransportChannel;
  readonly issuedAt: string;
  readonly validUntil: string;
}

export type BackgroundAlertTransportLifecycleStatus =
  | "ready"
  | "attempt_planned"
  | "retry_wait"
  | "provider_acknowledged"
  | "terminal_failed"
  | "ambiguous_manual_review";

export interface BackgroundAlertTransportLifecycleState {
  readonly stateVersion: "nivedge-background-alert-transport-state-v1";
  readonly accountScopeReference: string;
  readonly deliveryIntentReference: string;
  readonly episodeReference: string;
  readonly status: BackgroundAlertTransportLifecycleStatus;
  readonly attemptsPlanned: number;
  readonly channel?: BackgroundAlertTransportChannel;
  readonly policySnapshotReference?: string;
  readonly currentAttemptReference?: string;
  readonly currentAttemptPlannedAt?: string;
  readonly currentPermitReference?: string;
  readonly nextAttemptNotBefore?: string;
  readonly providerAcknowledgedAt?: string;
  readonly providerAcknowledgementReference?: string;
  readonly terminalAt?: string;
  readonly terminalReason?: string;
  readonly lastOutcomeReference?: string;
  readonly userDeliveryConfirmed: false;
  readonly orderExecutionAllowed: false;
}

export interface BackgroundAlertTransportAttemptPlan {
  readonly planVersion: "nivedge-background-alert-transport-attempt-v1";
  readonly attemptReference: string;
  readonly attemptNumber: number;
  readonly accountScopeReference: string;
  readonly deliveryIntentReference: string;
  readonly episodeReference: string;
  readonly channel: BackgroundAlertTransportChannel;
  readonly permitReference: string;
  readonly transportPolicyReference: string;
  readonly policySnapshotReference: string;
  readonly plannedAt: string;
  readonly transportExecutedByContract: false;
  readonly userDeliveryConfirmed: false;
  readonly orderExecutionAllowed: false;
}

export type BackgroundAlertTransportObservationOutcome =
  | "provider_acknowledged"
  | "retryable_failure"
  | "terminal_failure"
  | "transport_unknown";

export interface BackgroundAlertTransportObservation {
  readonly observationVersion: "nivedge-background-alert-transport-observation-v1";
  readonly attemptReference: string;
  readonly observedAt: string;
  readonly outcome: BackgroundAlertTransportObservationOutcome;
  readonly outcomeReference: string;
  readonly providerAcknowledgementReference?: string;
  readonly failureCode?: string;
}

export type BackgroundAlertTransportAuditEventType =
  | "transport_attempt_planned"
  | "transport_provider_acknowledged"
  | "transport_retry_scheduled"
  | "transport_retry_exhausted"
  | "transport_terminal_failed"
  | "transport_ambiguous_manual_review";

export interface BackgroundAlertTransportAuditEnvelope {
  readonly auditVersion: "nivedge-background-alert-transport-audit-v1";
  readonly auditReference: string;
  readonly eventType: BackgroundAlertTransportAuditEventType;
  readonly occurredAt: string;
  readonly accountScopeReference: string;
  readonly deliveryIntentReference: string;
  readonly episodeReference: string;
  readonly attemptReference: string;
  readonly attemptNumber: number;
  readonly channel: BackgroundAlertTransportChannel;
  readonly transportPolicyReference: string;
  readonly permitReference: string;
  readonly outcomeReference?: string;
  readonly decisionReason: string;
  readonly transportExecutedByContract: false;
  readonly userDeliveryConfirmed: false;
  readonly orderExecutionAllowed: false;
}

export interface BackgroundAlertTransportPlanResult {
  readonly state: BackgroundAlertTransportLifecycleState;
  readonly plan: BackgroundAlertTransportAttemptPlan;
  readonly audit: BackgroundAlertTransportAuditEnvelope;
}

export interface BackgroundAlertTransportObservationResult {
  readonly state: BackgroundAlertTransportLifecycleState;
  readonly audit: BackgroundAlertTransportAuditEnvelope;
}

const maxReferenceLength = 256;
const maxAttemptsLimit = 10;
const maxRetryDelaySecondsLimit = 7 * 24 * 60 * 60;

function hashParts(namespace: string, parts: readonly string[]): string {
  const hash = createHash("sha256");
  hash.update(namespace, "utf8");
  for (const part of parts) {
    hash.update("\u0000", "utf8");
    hash.update(part, "utf8");
  }
  return hash.digest("hex");
}

function requireOpaqueReference(value: string, name: string): string {
  const normalized = requireNonEmptyText(value, name);
  if (
    normalized.length > maxReferenceLength ||
    /[\u0000-\u001f\u007f]/.test(normalized)
  ) {
    throw new TypeError(`${name} is invalid.`);
  }
  return normalized;
}

function requirePositiveSafeInteger(
  value: number,
  name: string,
  maximum: number,
): number {
  if (
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value > maximum
  ) {
    throw new TypeError(`${name} is invalid.`);
  }
  return value;
}

function requireChannel(
  value: BackgroundAlertTransportChannel,
): BackgroundAlertTransportChannel {
  if (
    !(backgroundAlertTransportChannels as readonly string[]).includes(value)
  ) {
    throw new TypeError("transport channel is unsupported.");
  }
  return value;
}

function normalizePolicy(
  policy: BackgroundAlertTransportPolicy,
): BackgroundAlertTransportPolicy {
  const maxAttempts = requirePositiveSafeInteger(
    policy.maxAttempts,
    "policy.maxAttempts",
    maxAttemptsLimit,
  );
  const baseRetryDelaySeconds = requirePositiveSafeInteger(
    policy.baseRetryDelaySeconds,
    "policy.baseRetryDelaySeconds",
    maxRetryDelaySecondsLimit,
  );
  const maxRetryDelaySeconds = requirePositiveSafeInteger(
    policy.maxRetryDelaySeconds,
    "policy.maxRetryDelaySeconds",
    maxRetryDelaySecondsLimit,
  );
  if (baseRetryDelaySeconds > maxRetryDelaySeconds) {
    throw new TypeError(
      "policy.baseRetryDelaySeconds must not exceed policy.maxRetryDelaySeconds.",
    );
  }
  return Object.freeze({
    policyReference: requireOpaqueReference(
      policy.policyReference,
      "policy.policyReference",
    ),
    maxAttempts,
    baseRetryDelaySeconds,
    maxRetryDelaySeconds,
  });
}

function createPolicySnapshotReference(
  policy: BackgroundAlertTransportPolicy,
): string {
  return `nivedge-background-alert-transport-policy-v1:${hashParts(
    "nivedge-background-alert-transport-policy-v1",
    [
      policy.policyReference,
      String(policy.maxAttempts),
      String(policy.baseRetryDelaySeconds),
      String(policy.maxRetryDelaySeconds),
    ],
  )}`;
}

function validateIntent(
  intent: BackgroundAlertDeliveryIntent,
): BackgroundAlertDeliveryIntent {
  const accountScopeReference = requireOpaqueReference(
    intent.accountScopeReference,
    "intent.accountScopeReference",
  );
  const deliveryIntentReference = requireOpaqueReference(
    intent.deliveryIntentReference,
    "intent.deliveryIntentReference",
  );
  const episodeReference = requireOpaqueReference(
    intent.episodeReference,
    "intent.episodeReference",
  );
  requireOpaqueReference(intent.alertId, "intent.alertId");
  requireOpaqueReference(intent.sourceReference, "intent.sourceReference");
  const observedAt = requireIso8601Timestamp(
    intent.observedAt,
    "intent.observedAt",
  );
  const evaluatedAt = requireIso8601Timestamp(
    intent.evaluatedAt,
    "intent.evaluatedAt",
  );
  if (
    iso8601TimestampMs(evaluatedAt, "intent.evaluatedAt") <
    iso8601TimestampMs(observedAt, "intent.observedAt")
  ) {
    throw new TypeError(
      "intent.evaluatedAt cannot precede intent.observedAt.",
    );
  }
  if (
    !Number.isFinite(intent.target) ||
    intent.target <= 0 ||
    !Number.isFinite(intent.currentPrice) ||
    intent.currentPrice <= 0
  ) {
    throw new TypeError("intent price fields are invalid.");
  }
  return Object.freeze({
    ...intent,
    accountScopeReference,
    deliveryIntentReference,
    episodeReference,
  });
}

function validatePermit(input: {
  readonly permit: BackgroundAlertChannelPermit;
  readonly intent: BackgroundAlertDeliveryIntent;
  readonly plannedAt: string;
}): BackgroundAlertChannelPermit {
  const permit = input.permit;
  if (permit.permitVersion !== "nivedge-background-alert-channel-permit-v1") {
    throw new TypeError("channel permit version is unsupported.");
  }
  const accountScopeReference = requireOpaqueReference(
    permit.accountScopeReference,
    "permit.accountScopeReference",
  );
  const deliveryIntentReference = requireOpaqueReference(
    permit.deliveryIntentReference,
    "permit.deliveryIntentReference",
  );
  if (
    accountScopeReference !== input.intent.accountScopeReference ||
    deliveryIntentReference !== input.intent.deliveryIntentReference
  ) {
    throw new TypeError(
      "channel permit does not bind the delivery intent/account scope.",
    );
  }
  const channel = requireChannel(permit.channel);
  const issuedAt = requireIso8601Timestamp(permit.issuedAt, "permit.issuedAt");
  const validUntil = requireIso8601Timestamp(
    permit.validUntil,
    "permit.validUntil",
  );
  const issuedAtMs = iso8601TimestampMs(issuedAt, "permit.issuedAt");
  const validUntilMs = iso8601TimestampMs(validUntil, "permit.validUntil");
  const plannedAtMs = iso8601TimestampMs(input.plannedAt, "plannedAt");
  if (validUntilMs <= issuedAtMs) {
    throw new TypeError("channel permit validity window is invalid.");
  }
  if (plannedAtMs < issuedAtMs || plannedAtMs >= validUntilMs) {
    throw new TypeError("channel permit is not valid at plannedAt.");
  }
  return Object.freeze({
    permitVersion: "nivedge-background-alert-channel-permit-v1" as const,
    permitReference: requireOpaqueReference(
      permit.permitReference,
      "permit.permitReference",
    ),
    accountScopeReference,
    deliveryIntentReference,
    channel,
    issuedAt,
    validUntil,
  });
}

function validateState(
  rawState: BackgroundAlertTransportLifecycleState,
): BackgroundAlertTransportLifecycleState {
  if (
    rawState.stateVersion !== "nivedge-background-alert-transport-state-v1"
  ) {
    throw new TypeError("transport state version is unsupported.");
  }
  const accountScopeReference = requireOpaqueReference(
    rawState.accountScopeReference,
    "state.accountScopeReference",
  );
  const deliveryIntentReference = requireOpaqueReference(
    rawState.deliveryIntentReference,
    "state.deliveryIntentReference",
  );
  const episodeReference = requireOpaqueReference(
    rawState.episodeReference,
    "state.episodeReference",
  );
  if (
    !Number.isSafeInteger(rawState.attemptsPlanned) ||
    rawState.attemptsPlanned < 0 ||
    rawState.attemptsPlanned > maxAttemptsLimit
  ) {
    throw new TypeError("state.attemptsPlanned is invalid.");
  }
  if (
    rawState.userDeliveryConfirmed !== false ||
    rawState.orderExecutionAllowed !== false
  ) {
    throw new TypeError(
      "transport state violates delivery/execution safety invariants.",
    );
  }

  const status = rawState.status;
  if (
    ![
      "ready",
      "attempt_planned",
      "retry_wait",
      "provider_acknowledged",
      "terminal_failed",
      "ambiguous_manual_review",
    ].includes(status)
  ) {
    throw new TypeError("transport state status is unsupported.");
  }

  const channel =
    rawState.channel === undefined
      ? undefined
      : requireChannel(rawState.channel);
  const policySnapshotReference =
    rawState.policySnapshotReference === undefined
      ? undefined
      : requireOpaqueReference(
          rawState.policySnapshotReference,
          "state.policySnapshotReference",
        );
  const currentAttemptReference =
    rawState.currentAttemptReference === undefined
      ? undefined
      : requireOpaqueReference(
          rawState.currentAttemptReference,
          "state.currentAttemptReference",
        );
  const currentAttemptPlannedAt =
    rawState.currentAttemptPlannedAt === undefined
      ? undefined
      : requireIso8601Timestamp(
          rawState.currentAttemptPlannedAt,
          "state.currentAttemptPlannedAt",
        );
  const currentPermitReference =
    rawState.currentPermitReference === undefined
      ? undefined
      : requireOpaqueReference(
          rawState.currentPermitReference,
          "state.currentPermitReference",
        );
  const nextAttemptNotBefore =
    rawState.nextAttemptNotBefore === undefined
      ? undefined
      : requireIso8601Timestamp(
          rawState.nextAttemptNotBefore,
          "state.nextAttemptNotBefore",
        );
  const lastOutcomeReference =
    rawState.lastOutcomeReference === undefined
      ? undefined
      : requireOpaqueReference(
          rawState.lastOutcomeReference,
          "state.lastOutcomeReference",
        );

  if (status === "ready") {
    if (
      rawState.attemptsPlanned !== 0 ||
      channel !== undefined ||
      policySnapshotReference !== undefined ||
      currentAttemptReference !== undefined ||
      currentAttemptPlannedAt !== undefined ||
      currentPermitReference !== undefined ||
      nextAttemptNotBefore !== undefined ||
      lastOutcomeReference !== undefined
    ) {
      throw new TypeError("ready transport state contains attempt evidence.");
    }
  }

  if (status === "attempt_planned") {
    if (
      rawState.attemptsPlanned < 1 ||
      channel === undefined ||
      policySnapshotReference === undefined ||
      currentAttemptReference === undefined ||
      currentAttemptPlannedAt === undefined ||
      currentPermitReference === undefined ||
      nextAttemptNotBefore !== undefined ||
      lastOutcomeReference !== undefined
    ) {
      throw new TypeError("attempt_planned state is incomplete.");
    }
  }

  if (status === "retry_wait") {
    if (
      rawState.attemptsPlanned < 1 ||
      channel === undefined ||
      policySnapshotReference === undefined ||
      currentAttemptReference !== undefined ||
      currentAttemptPlannedAt !== undefined ||
      currentPermitReference !== undefined ||
      nextAttemptNotBefore === undefined ||
      lastOutcomeReference === undefined
    ) {
      throw new TypeError("retry_wait state is incomplete.");
    }
  }

  if (
    status === "provider_acknowledged" ||
    status === "terminal_failed" ||
    status === "ambiguous_manual_review"
  ) {
    if (
      rawState.attemptsPlanned < 1 ||
      channel === undefined ||
      policySnapshotReference === undefined ||
      currentAttemptReference !== undefined ||
      currentAttemptPlannedAt !== undefined ||
      currentPermitReference !== undefined ||
      nextAttemptNotBefore !== undefined
    ) {
      throw new TypeError("terminal transport state contains active attempt evidence.");
    }
  }

  if (status === "provider_acknowledged") {
    if (
      rawState.providerAcknowledgedAt === undefined ||
      rawState.providerAcknowledgementReference === undefined ||
      lastOutcomeReference === undefined ||
      rawState.terminalAt !== undefined ||
      rawState.terminalReason !== undefined
    ) {
      throw new TypeError("provider acknowledgement state is incomplete.");
    }
    requireIso8601Timestamp(
      rawState.providerAcknowledgedAt,
      "state.providerAcknowledgedAt",
    );
    requireOpaqueReference(
      rawState.providerAcknowledgementReference,
      "state.providerAcknowledgementReference",
    );
  } else if (
    rawState.providerAcknowledgedAt !== undefined ||
    rawState.providerAcknowledgementReference !== undefined
  ) {
    throw new TypeError(
      "non-acknowledged transport state contains acknowledgement evidence.",
    );
  }

  if (
    status === "terminal_failed" ||
    status === "ambiguous_manual_review"
  ) {
    if (
      rawState.terminalAt === undefined ||
      rawState.terminalReason === undefined ||
      rawState.lastOutcomeReference === undefined
    ) {
      throw new TypeError("terminal transport state is incomplete.");
    }
    requireIso8601Timestamp(rawState.terminalAt, "state.terminalAt");
    requireOpaqueReference(rawState.terminalReason, "state.terminalReason");
    requireOpaqueReference(
      rawState.lastOutcomeReference,
      "state.lastOutcomeReference",
    );
  } else if (
    rawState.terminalAt !== undefined ||
    rawState.terminalReason !== undefined
  ) {
    throw new TypeError(
      "non-terminal transport state contains terminal evidence.",
    );
  }

  return Object.freeze({
    ...rawState,
    accountScopeReference,
    deliveryIntentReference,
    episodeReference,
    ...(channel === undefined ? {} : { channel }),
    ...(policySnapshotReference === undefined
      ? {}
      : { policySnapshotReference }),
    ...(currentAttemptReference === undefined
      ? {}
      : { currentAttemptReference }),
    ...(currentAttemptPlannedAt === undefined
      ? {}
      : { currentAttemptPlannedAt }),
    ...(currentPermitReference === undefined
      ? {}
      : { currentPermitReference }),
    ...(nextAttemptNotBefore === undefined ? {} : { nextAttemptNotBefore }),
    ...(lastOutcomeReference === undefined ? {} : { lastOutcomeReference }),
    userDeliveryConfirmed: false as const,
    orderExecutionAllowed: false as const,
  });
}

export function validateBackgroundAlertTransportLifecycleState(
  state: BackgroundAlertTransportLifecycleState,
): BackgroundAlertTransportLifecycleState {
  return validateState(state);
}

function bindStateToIntent(input: {
  readonly state: BackgroundAlertTransportLifecycleState;
  readonly intent: BackgroundAlertDeliveryIntent;
}): void {
  if (
    input.state.accountScopeReference !== input.intent.accountScopeReference ||
    input.state.deliveryIntentReference !== input.intent.deliveryIntentReference ||
    input.state.episodeReference !== input.intent.episodeReference
  ) {
    throw new TypeError(
      "transport state does not bind the supplied delivery intent.",
    );
  }
}

function createAttemptReference(input: {
  readonly deliveryIntentReference: string;
  readonly channel: BackgroundAlertTransportChannel;
  readonly attemptNumber: number;
  readonly permitReference: string;
  readonly policySnapshotReference: string;
}): string {
  return `nivedge-background-alert-transport-attempt-v1:${hashParts(
    "nivedge-background-alert-transport-attempt-v1",
    [
      input.deliveryIntentReference,
      input.channel,
      String(input.attemptNumber),
      input.permitReference,
      input.policySnapshotReference,
    ],
  )}`;
}

function auditEnvelope(input: {
  readonly eventType: BackgroundAlertTransportAuditEventType;
  readonly occurredAt: string;
  readonly accountScopeReference: string;
  readonly deliveryIntentReference: string;
  readonly episodeReference: string;
  readonly attemptReference: string;
  readonly attemptNumber: number;
  readonly channel: BackgroundAlertTransportChannel;
  readonly transportPolicyReference: string;
  readonly permitReference: string;
  readonly decisionReason: string;
  readonly outcomeReference?: string;
}): BackgroundAlertTransportAuditEnvelope {
  const canonicalParts = [
    input.eventType,
    input.occurredAt,
    input.accountScopeReference,
    input.deliveryIntentReference,
    input.episodeReference,
    input.attemptReference,
    String(input.attemptNumber),
    input.channel,
    input.transportPolicyReference,
    input.permitReference,
    input.decisionReason,
    input.outcomeReference ?? "",
  ];
  return Object.freeze({
    auditVersion: "nivedge-background-alert-transport-audit-v1" as const,
    auditReference:
      `nivedge-background-alert-transport-audit-v1:${hashParts(
        "nivedge-background-alert-transport-audit-v1",
        canonicalParts,
      )}`,
    eventType: input.eventType,
    occurredAt: input.occurredAt,
    accountScopeReference: input.accountScopeReference,
    deliveryIntentReference: input.deliveryIntentReference,
    episodeReference: input.episodeReference,
    attemptReference: input.attemptReference,
    attemptNumber: input.attemptNumber,
    channel: input.channel,
    transportPolicyReference: input.transportPolicyReference,
    permitReference: input.permitReference,
    ...(input.outcomeReference === undefined
      ? {}
      : { outcomeReference: input.outcomeReference }),
    decisionReason: input.decisionReason,
    transportExecutedByContract: false as const,
    userDeliveryConfirmed: false as const,
    orderExecutionAllowed: false as const,
  });
}

export function createBackgroundAlertTransportLifecycleState(
  rawIntent: BackgroundAlertDeliveryIntent,
): BackgroundAlertTransportLifecycleState {
  const intent = validateIntent(rawIntent);
  return Object.freeze({
    stateVersion: "nivedge-background-alert-transport-state-v1" as const,
    accountScopeReference: intent.accountScopeReference,
    deliveryIntentReference: intent.deliveryIntentReference,
    episodeReference: intent.episodeReference,
    status: "ready" as const,
    attemptsPlanned: 0,
    userDeliveryConfirmed: false as const,
    orderExecutionAllowed: false as const,
  });
}

export function planBackgroundAlertTransportAttempt(input: {
  readonly intent: BackgroundAlertDeliveryIntent;
  readonly state: BackgroundAlertTransportLifecycleState;
  readonly permit: BackgroundAlertChannelPermit;
  readonly policy: BackgroundAlertTransportPolicy;
  readonly plannedAt: string;
}): BackgroundAlertTransportPlanResult {
  const intent = validateIntent(input.intent);
  const state = validateState(input.state);
  bindStateToIntent({ state, intent });
  const policy = normalizePolicy(input.policy);
  const policySnapshotReference = createPolicySnapshotReference(policy);
  const plannedAt = requireIso8601Timestamp(input.plannedAt, "plannedAt");
  if (
    iso8601TimestampMs(plannedAt, "plannedAt") <
    iso8601TimestampMs(intent.evaluatedAt, "intent.evaluatedAt")
  ) {
    throw new TypeError(
      "transport attempt cannot precede delivery-intent evaluation.",
    );
  }

  if (state.status !== "ready" && state.status !== "retry_wait") {
    throw new TypeError("transport state is not eligible for a new attempt.");
  }
  if (state.attemptsPlanned >= policy.maxAttempts) {
    throw new TypeError("transport retry policy has no remaining attempts.");
  }
  if (
    state.status === "retry_wait" &&
    state.policySnapshotReference !== policySnapshotReference
  ) {
    throw new TypeError("transport retry policy snapshot changed.");
  }
  if (
    state.status === "retry_wait" &&
    iso8601TimestampMs(plannedAt, "plannedAt") <
      iso8601TimestampMs(
        state.nextAttemptNotBefore!,
        "state.nextAttemptNotBefore",
      )
  ) {
    throw new TypeError("transport retry is not yet eligible.");
  }

  const permit = validatePermit({ permit: input.permit, intent, plannedAt });
  if (state.channel !== undefined && state.channel !== permit.channel) {
    throw new TypeError(
      "transport retry must remain bound to the original channel.",
    );
  }

  const attemptNumber = state.attemptsPlanned + 1;
  const attemptReference = createAttemptReference({
    deliveryIntentReference: intent.deliveryIntentReference,
    channel: permit.channel,
    attemptNumber,
    permitReference: permit.permitReference,
    policySnapshotReference,
  });

  const plan = Object.freeze({
    planVersion: "nivedge-background-alert-transport-attempt-v1" as const,
    attemptReference,
    attemptNumber,
    accountScopeReference: intent.accountScopeReference,
    deliveryIntentReference: intent.deliveryIntentReference,
    episodeReference: intent.episodeReference,
    channel: permit.channel,
    permitReference: permit.permitReference,
    transportPolicyReference: policy.policyReference,
    policySnapshotReference,
    plannedAt,
    transportExecutedByContract: false as const,
    userDeliveryConfirmed: false as const,
    orderExecutionAllowed: false as const,
  });

  const nextState = validateState({
    stateVersion: "nivedge-background-alert-transport-state-v1",
    accountScopeReference: intent.accountScopeReference,
    deliveryIntentReference: intent.deliveryIntentReference,
    episodeReference: intent.episodeReference,
    status: "attempt_planned",
    attemptsPlanned: attemptNumber,
    channel: permit.channel,
    policySnapshotReference,
    currentAttemptReference: attemptReference,
    currentAttemptPlannedAt: plannedAt,
    currentPermitReference: permit.permitReference,
    userDeliveryConfirmed: false,
    orderExecutionAllowed: false,
  });

  return Object.freeze({
    state: nextState,
    plan,
    audit: auditEnvelope({
      eventType: "transport_attempt_planned",
      occurredAt: plannedAt,
      accountScopeReference: intent.accountScopeReference,
      deliveryIntentReference: intent.deliveryIntentReference,
      episodeReference: intent.episodeReference,
      attemptReference,
      attemptNumber,
      channel: permit.channel,
      transportPolicyReference: policy.policyReference,
      permitReference: permit.permitReference,
      decisionReason: "channel_permit_valid_and_attempt_available",
    }),
  });
}

function retryDelaySeconds(input: {
  readonly attemptsPlanned: number;
  readonly policy: BackgroundAlertTransportPolicy;
}): number {
  const multiplier = 2 ** Math.max(0, input.attemptsPlanned - 1);
  return Math.min(
    input.policy.maxRetryDelaySeconds,
    input.policy.baseRetryDelaySeconds * multiplier,
  );
}

function addSeconds(timestamp: string, seconds: number): string {
  return new Date(
    iso8601TimestampMs(timestamp, "timestamp") + seconds * 1_000,
  ).toISOString();
}

function validateObservation(
  observation: BackgroundAlertTransportObservation,
): BackgroundAlertTransportObservation {
  if (
    observation.observationVersion !==
    "nivedge-background-alert-transport-observation-v1"
  ) {
    throw new TypeError("transport observation version is unsupported.");
  }
  const attemptReference = requireOpaqueReference(
    observation.attemptReference,
    "observation.attemptReference",
  );
  const observedAt = requireIso8601Timestamp(
    observation.observedAt,
    "observation.observedAt",
  );
  const outcomeReference = requireOpaqueReference(
    observation.outcomeReference,
    "observation.outcomeReference",
  );
  if (
    ![
      "provider_acknowledged",
      "retryable_failure",
      "terminal_failure",
      "transport_unknown",
    ].includes(observation.outcome)
  ) {
    throw new TypeError("transport observation outcome is unsupported.");
  }

  if (observation.outcome === "provider_acknowledged") {
    if (
      observation.providerAcknowledgementReference === undefined ||
      observation.failureCode !== undefined
    ) {
      throw new TypeError("provider acknowledgement observation is incomplete.");
    }
    requireOpaqueReference(
      observation.providerAcknowledgementReference,
      "observation.providerAcknowledgementReference",
    );
  } else {
    if (observation.providerAcknowledgementReference !== undefined) {
      throw new TypeError(
        "non-acknowledged observation contains acknowledgement evidence.",
      );
    }
    if (
      observation.outcome !== "transport_unknown" &&
      observation.failureCode === undefined
    ) {
      throw new TypeError("failure observation requires failureCode.");
    }
  }

  if (observation.failureCode !== undefined) {
    requireOpaqueReference(observation.failureCode, "observation.failureCode");
  }

  return Object.freeze({
    ...observation,
    attemptReference,
    observedAt,
    outcomeReference,
  });
}

export function applyBackgroundAlertTransportObservation(input: {
  readonly intent: BackgroundAlertDeliveryIntent;
  readonly state: BackgroundAlertTransportLifecycleState;
  readonly plan: BackgroundAlertTransportAttemptPlan;
  readonly observation: BackgroundAlertTransportObservation;
  readonly policy: BackgroundAlertTransportPolicy;
}): BackgroundAlertTransportObservationResult {
  const intent = validateIntent(input.intent);
  const state = validateState(input.state);
  bindStateToIntent({ state, intent });
  const policy = normalizePolicy(input.policy);
  const observation = validateObservation(input.observation);
  const plan = input.plan;

  if (state.status !== "attempt_planned") {
    throw new TypeError(
      "transport observation requires an attempt_planned state.",
    );
  }
  if (
    plan.planVersion !== "nivedge-background-alert-transport-attempt-v1" ||
    plan.accountScopeReference !== intent.accountScopeReference ||
    plan.deliveryIntentReference !== intent.deliveryIntentReference ||
    plan.episodeReference !== intent.episodeReference ||
    plan.attemptReference !== state.currentAttemptReference ||
    plan.attemptNumber !== state.attemptsPlanned ||
    plan.channel !== state.channel ||
    plan.permitReference !== state.currentPermitReference ||
    plan.transportPolicyReference !== policy.policyReference ||
    plan.policySnapshotReference !== createPolicySnapshotReference(policy) ||
    plan.policySnapshotReference !== state.policySnapshotReference ||
    plan.plannedAt !== state.currentAttemptPlannedAt
  ) {
    throw new TypeError("transport plan does not match the active attempt state.");
  }
  if (
    plan.transportExecutedByContract !== false ||
    plan.userDeliveryConfirmed !== false ||
    plan.orderExecutionAllowed !== false
  ) {
    throw new TypeError("transport plan violates safety invariants.");
  }
  if (observation.attemptReference !== plan.attemptReference) {
    throw new TypeError("transport observation binds another attempt.");
  }
  if (
    iso8601TimestampMs(observation.observedAt, "observation.observedAt") <
    iso8601TimestampMs(plan.plannedAt, "plan.plannedAt")
  ) {
    throw new TypeError(
      "transport observation cannot precede the planned attempt.",
    );
  }

  const common = {
    stateVersion: "nivedge-background-alert-transport-state-v1" as const,
    accountScopeReference: intent.accountScopeReference,
    deliveryIntentReference: intent.deliveryIntentReference,
    episodeReference: intent.episodeReference,
    attemptsPlanned: state.attemptsPlanned,
    channel: plan.channel,
    policySnapshotReference: plan.policySnapshotReference,
    userDeliveryConfirmed: false as const,
    orderExecutionAllowed: false as const,
  };

  if (observation.outcome === "provider_acknowledged") {
    const providerAcknowledgementReference = requireOpaqueReference(
      observation.providerAcknowledgementReference!,
      "observation.providerAcknowledgementReference",
    );
    const nextState = validateState({
      ...common,
      status: "provider_acknowledged",
      providerAcknowledgedAt: observation.observedAt,
      providerAcknowledgementReference,
      lastOutcomeReference: observation.outcomeReference,
    });
    return Object.freeze({
      state: nextState,
      audit: auditEnvelope({
        eventType: "transport_provider_acknowledged",
        occurredAt: observation.observedAt,
        accountScopeReference: intent.accountScopeReference,
        deliveryIntentReference: intent.deliveryIntentReference,
        episodeReference: intent.episodeReference,
        attemptReference: plan.attemptReference,
        attemptNumber: plan.attemptNumber,
        channel: plan.channel,
        transportPolicyReference: policy.policyReference,
        permitReference: plan.permitReference,
        outcomeReference: observation.outcomeReference,
        decisionReason:
          "provider_acknowledged_transport_not_end_user_delivery",
      }),
    });
  }

  if (observation.outcome === "transport_unknown") {
    const nextState = validateState({
      ...common,
      status: "ambiguous_manual_review",
      terminalAt: observation.observedAt,
      terminalReason: "transport_outcome_ambiguous_no_automatic_retry",
      lastOutcomeReference: observation.outcomeReference,
    });
    return Object.freeze({
      state: nextState,
      audit: auditEnvelope({
        eventType: "transport_ambiguous_manual_review",
        occurredAt: observation.observedAt,
        accountScopeReference: intent.accountScopeReference,
        deliveryIntentReference: intent.deliveryIntentReference,
        episodeReference: intent.episodeReference,
        attemptReference: plan.attemptReference,
        attemptNumber: plan.attemptNumber,
        channel: plan.channel,
        transportPolicyReference: policy.policyReference,
        permitReference: plan.permitReference,
        outcomeReference: observation.outcomeReference,
        decisionReason: "ambiguous_transport_must_not_auto_retry",
      }),
    });
  }

  const failureCode = requireOpaqueReference(
    observation.failureCode!,
    "observation.failureCode",
  );

  if (observation.outcome === "terminal_failure") {
    const nextState = validateState({
      ...common,
      status: "terminal_failed",
      terminalAt: observation.observedAt,
      terminalReason: failureCode,
      lastOutcomeReference: observation.outcomeReference,
    });
    return Object.freeze({
      state: nextState,
      audit: auditEnvelope({
        eventType: "transport_terminal_failed",
        occurredAt: observation.observedAt,
        accountScopeReference: intent.accountScopeReference,
        deliveryIntentReference: intent.deliveryIntentReference,
        episodeReference: intent.episodeReference,
        attemptReference: plan.attemptReference,
        attemptNumber: plan.attemptNumber,
        channel: plan.channel,
        transportPolicyReference: policy.policyReference,
        permitReference: plan.permitReference,
        outcomeReference: observation.outcomeReference,
        decisionReason: failureCode,
      }),
    });
  }

  if (state.attemptsPlanned >= policy.maxAttempts) {
    const nextState = validateState({
      ...common,
      status: "terminal_failed",
      terminalAt: observation.observedAt,
      terminalReason: "retry_attempt_limit_exhausted",
      lastOutcomeReference: observation.outcomeReference,
    });
    return Object.freeze({
      state: nextState,
      audit: auditEnvelope({
        eventType: "transport_retry_exhausted",
        occurredAt: observation.observedAt,
        accountScopeReference: intent.accountScopeReference,
        deliveryIntentReference: intent.deliveryIntentReference,
        episodeReference: intent.episodeReference,
        attemptReference: plan.attemptReference,
        attemptNumber: plan.attemptNumber,
        channel: plan.channel,
        transportPolicyReference: policy.policyReference,
        permitReference: plan.permitReference,
        outcomeReference: observation.outcomeReference,
        decisionReason: "retry_attempt_limit_exhausted",
      }),
    });
  }

  const nextAttemptNotBefore = addSeconds(
    observation.observedAt,
    retryDelaySeconds({
      attemptsPlanned: state.attemptsPlanned,
      policy,
    }),
  );
  const nextState = validateState({
    ...common,
    status: "retry_wait",
    nextAttemptNotBefore,
    lastOutcomeReference: observation.outcomeReference,
  });

  return Object.freeze({
    state: nextState,
    audit: auditEnvelope({
      eventType: "transport_retry_scheduled",
      occurredAt: observation.observedAt,
      accountScopeReference: intent.accountScopeReference,
      deliveryIntentReference: intent.deliveryIntentReference,
      episodeReference: intent.episodeReference,
      attemptReference: plan.attemptReference,
      attemptNumber: plan.attemptNumber,
      channel: plan.channel,
      transportPolicyReference: policy.policyReference,
      permitReference: plan.permitReference,
      outcomeReference: observation.outcomeReference,
      decisionReason: failureCode,
    }),
  });
}
