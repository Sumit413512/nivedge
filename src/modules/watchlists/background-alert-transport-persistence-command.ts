/// <reference types="node" />
import { createHash } from "node:crypto";
import {
  backgroundAlertTransportChannels,
  validateBackgroundAlertTransportLifecycleState,
  type BackgroundAlertTransportAttemptPlan,
  type BackgroundAlertTransportAuditEnvelope,
  type BackgroundAlertTransportLifecycleState,
  type BackgroundAlertTransportObservation,
  type BackgroundAlertTransportObservationResult,
  type BackgroundAlertTransportPlanResult,
} from "./background-alert-transport-lifecycle";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText,
} from "../../domain/validation";

export type BackgroundAlertTransportPersistencePrecondition =
  | {
      readonly kind: "command_receipt_absent";
      readonly commandReference: string;
    }
  | {
      readonly kind: "delivery_intent_reference_exists";
      readonly accountScopeReference: string;
      readonly deliveryIntentReference: string;
    }
  | {
      readonly kind: "transport_state_absent";
      readonly accountScopeReference: string;
      readonly deliveryIntentReference: string;
    }
  | {
      readonly kind: "transport_state_matches";
      readonly accountScopeReference: string;
      readonly deliveryIntentReference: string;
      readonly expectedSnapshotReference: string;
    }
  | {
      readonly kind: "transport_attempt_reference_absent";
      readonly accountScopeReference: string;
      readonly deliveryIntentReference: string;
      readonly attemptReference: string;
    }
  | {
      readonly kind: "transport_attempt_reference_exists";
      readonly accountScopeReference: string;
      readonly deliveryIntentReference: string;
      readonly attemptReference: string;
    }
  | {
      readonly kind: "transport_outcome_reference_absent";
      readonly outcomeReference: string;
    }
  | {
      readonly kind: "transport_audit_reference_absent";
      readonly auditReference: string;
    };

export interface BackgroundAlertTransportOutcomeReceipt {
  readonly receiptVersion:
    "nivedge-background-alert-transport-outcome-receipt-v1";
  readonly outcomeReference: string;
  readonly attemptReference: string;
  readonly accountScopeReference: string;
  readonly deliveryIntentReference: string;
  readonly observedAt: string;
  readonly outcome: BackgroundAlertTransportObservation["outcome"];
  readonly providerAcknowledgementReference?: string;
  readonly failureCode?: string;
}

export interface BackgroundAlertTransportPersistenceCommandReceipt {
  readonly receiptVersion:
    "nivedge-background-alert-transport-persistence-receipt-v1";
  readonly commandReference: string;
  readonly transitionKind: "attempt_planned" | "observation_applied";
  readonly accountScopeReference: string;
  readonly deliveryIntentReference: string;
  readonly occurredAt: string;
}

export type BackgroundAlertTransportPersistenceWrite =
  | {
      readonly kind: "replace_transport_state";
      readonly state: BackgroundAlertTransportLifecycleState;
    }
  | {
      readonly kind: "insert_transport_attempt";
      readonly plan: BackgroundAlertTransportAttemptPlan;
    }
  | {
      readonly kind: "record_transport_outcome";
      readonly receipt: BackgroundAlertTransportOutcomeReceipt;
    }
  | {
      readonly kind: "append_transport_audit";
      readonly audit: BackgroundAlertTransportAuditEnvelope;
    }
  | {
      readonly kind: "record_command_receipt";
      readonly receipt: BackgroundAlertTransportPersistenceCommandReceipt;
    };

export interface BackgroundAlertTransportPersistenceCommand {
  readonly commandVersion:
    "nivedge-background-alert-transport-persistence-command-v1";
  readonly commandReference: string;
  readonly transitionKind: "attempt_planned" | "observation_applied";
  readonly accountScopeReference: string;
  readonly deliveryIntentReference: string;
  readonly occurredAt: string;
  readonly atomicity: "all_or_nothing";
  readonly retrySemantics: "receipt_idempotent";
  readonly conflictSemantics: "reload_and_recompute";
  readonly preconditions:
    readonly BackgroundAlertTransportPersistencePrecondition[];
  readonly writes: readonly BackgroundAlertTransportPersistenceWrite[];
  readonly databaseExecutedByContract: false;
  readonly transportExecutedByContract: false;
  readonly userDeliveryConfirmed: false;
  readonly orderExecutionAllowed: false;
}

type CanonicalJson =
  | null
  | boolean
  | number
  | string
  | readonly CanonicalJson[]
  | { readonly [key: string]: CanonicalJson };

const maxReferenceLength = 256;

function canonicalize(value: unknown, name = "value"): CanonicalJson {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new TypeError(`${name} contains a non-finite number.`);
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((entry, index) =>
      canonicalize(entry, `${name}[${index}]`),
    );
  }
  if (typeof value === "object" && value !== null) {
    const source = value as Readonly<Record<string, unknown>>;
    const result: Record<string, CanonicalJson> = {};
    for (const key of Object.keys(source).sort()) {
      const entry = source[key];
      if (entry === undefined) continue;
      result[key] = canonicalize(entry, `${name}.${key}`);
    }
    return result;
  }
  throw new TypeError(`${name} contains unsupported non-JSON data.`);
}

function hashCanonical(namespace: string, value: unknown): string {
  const hash = createHash("sha256");
  hash.update(namespace, "utf8");
  hash.update("\u0000", "utf8");
  hash.update(JSON.stringify(canonicalize(value)), "utf8");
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

function sameBinding(
  left: BackgroundAlertTransportLifecycleState,
  right: BackgroundAlertTransportLifecycleState,
): boolean {
  return (
    left.accountScopeReference === right.accountScopeReference &&
    left.deliveryIntentReference === right.deliveryIntentReference &&
    left.episodeReference === right.episodeReference
  );
}

export function backgroundAlertTransportStateSnapshotReference(
  rawState: BackgroundAlertTransportLifecycleState,
): string {
  const state = validateBackgroundAlertTransportLifecycleState(rawState);
  return `nivedge-background-alert-transport-state-snapshot-v1:${hashCanonical(
    "nivedge-background-alert-transport-state-snapshot-v1",
    state,
  )}`;
}

function validatePlan(plan: BackgroundAlertTransportAttemptPlan):
  BackgroundAlertTransportAttemptPlan {
  if (
    plan.planVersion !== "nivedge-background-alert-transport-attempt-v1"
  ) {
    throw new TypeError("transport attempt-plan version is unsupported.");
  }
  if (
    plan.transportExecutedByContract !== false ||
    plan.userDeliveryConfirmed !== false ||
    plan.orderExecutionAllowed !== false
  ) {
    throw new TypeError("transport attempt plan violates safety invariants.");
  }
  if (!Number.isSafeInteger(plan.attemptNumber) || plan.attemptNumber < 1) {
    throw new TypeError("transport attempt number is invalid.");
  }
  if (
    !(backgroundAlertTransportChannels as readonly string[]).includes(
      plan.channel,
    )
  ) {
    throw new TypeError("transport attempt channel is unsupported.");
  }
  return Object.freeze({
    ...plan,
    attemptReference: requireOpaqueReference(
      plan.attemptReference,
      "plan.attemptReference",
    ),
    accountScopeReference: requireOpaqueReference(
      plan.accountScopeReference,
      "plan.accountScopeReference",
    ),
    deliveryIntentReference: requireOpaqueReference(
      plan.deliveryIntentReference,
      "plan.deliveryIntentReference",
    ),
    episodeReference: requireOpaqueReference(
      plan.episodeReference,
      "plan.episodeReference",
    ),
    permitReference: requireOpaqueReference(
      plan.permitReference,
      "plan.permitReference",
    ),
    transportPolicyReference: requireOpaqueReference(
      plan.transportPolicyReference,
      "plan.transportPolicyReference",
    ),
    policySnapshotReference: requireOpaqueReference(
      plan.policySnapshotReference,
      "plan.policySnapshotReference",
    ),
    plannedAt: requireIso8601Timestamp(plan.plannedAt, "plan.plannedAt"),
  });
}

function validateAudit(
  audit: BackgroundAlertTransportAuditEnvelope,
): BackgroundAlertTransportAuditEnvelope {
  if (
    audit.auditVersion !== "nivedge-background-alert-transport-audit-v1"
  ) {
    throw new TypeError("transport audit version is unsupported.");
  }
  if (
    audit.transportExecutedByContract !== false ||
    audit.userDeliveryConfirmed !== false ||
    audit.orderExecutionAllowed !== false
  ) {
    throw new TypeError("transport audit violates safety invariants.");
  }
  if (!Number.isSafeInteger(audit.attemptNumber) || audit.attemptNumber < 1) {
    throw new TypeError("transport audit attempt number is invalid.");
  }
  if (
    ![
      "transport_attempt_planned",
      "transport_provider_acknowledged",
      "transport_retry_scheduled",
      "transport_retry_exhausted",
      "transport_terminal_failed",
      "transport_ambiguous_manual_review",
    ].includes(audit.eventType)
  ) {
    throw new TypeError("transport audit event type is unsupported.");
  }
  if (
    !(backgroundAlertTransportChannels as readonly string[]).includes(
      audit.channel,
    )
  ) {
    throw new TypeError("transport audit channel is unsupported.");
  }
  return Object.freeze({
    ...audit,
    auditReference: requireOpaqueReference(
      audit.auditReference,
      "audit.auditReference",
    ),
    occurredAt: requireIso8601Timestamp(audit.occurredAt, "audit.occurredAt"),
    accountScopeReference: requireOpaqueReference(
      audit.accountScopeReference,
      "audit.accountScopeReference",
    ),
    deliveryIntentReference: requireOpaqueReference(
      audit.deliveryIntentReference,
      "audit.deliveryIntentReference",
    ),
    episodeReference: requireOpaqueReference(
      audit.episodeReference,
      "audit.episodeReference",
    ),
    attemptReference: requireOpaqueReference(
      audit.attemptReference,
      "audit.attemptReference",
    ),
    transportPolicyReference: requireOpaqueReference(
      audit.transportPolicyReference,
      "audit.transportPolicyReference",
    ),
    permitReference: requireOpaqueReference(
      audit.permitReference,
      "audit.permitReference",
    ),
    ...(audit.outcomeReference === undefined
      ? {}
      : {
          outcomeReference: requireOpaqueReference(
            audit.outcomeReference,
            "audit.outcomeReference",
          ),
        }),
    decisionReason: requireOpaqueReference(
      audit.decisionReason,
      "audit.decisionReason",
    ),
  });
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
  const providerAcknowledgementReference =
    observation.providerAcknowledgementReference === undefined
      ? undefined
      : requireOpaqueReference(
          observation.providerAcknowledgementReference,
          "observation.providerAcknowledgementReference",
        );
  const failureCode =
    observation.failureCode === undefined
      ? undefined
      : requireOpaqueReference(
          observation.failureCode,
          "observation.failureCode",
        );
  return Object.freeze({
    ...observation,
    attemptReference,
    observedAt,
    outcomeReference,
    ...(providerAcknowledgementReference === undefined
      ? {}
      : { providerAcknowledgementReference }),
    ...(failureCode === undefined ? {} : { failureCode }),
  });
}

function assertAuditMatchesPlan(input: {
  readonly audit: BackgroundAlertTransportAuditEnvelope;
  readonly plan: BackgroundAlertTransportAttemptPlan;
}): void {
  if (
    input.audit.accountScopeReference !== input.plan.accountScopeReference ||
    input.audit.deliveryIntentReference !== input.plan.deliveryIntentReference ||
    input.audit.episodeReference !== input.plan.episodeReference ||
    input.audit.attemptReference !== input.plan.attemptReference ||
    input.audit.attemptNumber !== input.plan.attemptNumber ||
    input.audit.channel !== input.plan.channel ||
    input.audit.transportPolicyReference !==
      input.plan.transportPolicyReference ||
    input.audit.permitReference !== input.plan.permitReference
  ) {
    throw new TypeError("transport audit does not bind the attempt plan.");
  }
}

function assertPlanMatchesState(input: {
  readonly plan: BackgroundAlertTransportAttemptPlan;
  readonly state: BackgroundAlertTransportLifecycleState;
}): void {
  if (
    input.state.status !== "attempt_planned" ||
    input.plan.accountScopeReference !== input.state.accountScopeReference ||
    input.plan.deliveryIntentReference !==
      input.state.deliveryIntentReference ||
    input.plan.episodeReference !== input.state.episodeReference ||
    input.plan.attemptReference !== input.state.currentAttemptReference ||
    input.plan.attemptNumber !== input.state.attemptsPlanned ||
    input.plan.channel !== input.state.channel ||
    input.plan.permitReference !== input.state.currentPermitReference ||
    input.plan.policySnapshotReference !==
      input.state.policySnapshotReference ||
    input.plan.plannedAt !== input.state.currentAttemptPlannedAt
  ) {
    throw new TypeError("transport attempt plan does not match lifecycle state.");
  }
}

function validatePlanTransition(input: {
  readonly previousState: BackgroundAlertTransportLifecycleState;
  readonly result: BackgroundAlertTransportPlanResult;
}): {
  readonly previousState: BackgroundAlertTransportLifecycleState;
  readonly nextState: BackgroundAlertTransportLifecycleState;
  readonly plan: BackgroundAlertTransportAttemptPlan;
  readonly audit: BackgroundAlertTransportAuditEnvelope;
} {
  const previousState = validateBackgroundAlertTransportLifecycleState(
    input.previousState,
  );
  const nextState = validateBackgroundAlertTransportLifecycleState(
    input.result.state,
  );
  const plan = validatePlan(input.result.plan);
  const audit = validateAudit(input.result.audit);

  if (!sameBinding(previousState, nextState)) {
    throw new TypeError(
      "transport persistence transition changes account/intent/episode binding.",
    );
  }
  if (
    previousState.status !== "ready" &&
    previousState.status !== "retry_wait"
  ) {
    throw new TypeError(
      "attempt-planned persistence requires a ready/retry_wait previous state.",
    );
  }
  if (nextState.status !== "attempt_planned") {
    throw new TypeError(
      "attempt-planned persistence requires attempt_planned next state.",
    );
  }
  if (nextState.attemptsPlanned !== previousState.attemptsPlanned + 1) {
    throw new TypeError("attempt-planned persistence has invalid attempt count.");
  }
  if (
    previousState.status === "retry_wait" &&
    (previousState.channel !== nextState.channel ||
      previousState.policySnapshotReference !==
        nextState.policySnapshotReference)
  ) {
    throw new TypeError(
      "retry attempt persistence changes channel or policy snapshot.",
    );
  }

  assertPlanMatchesState({ plan, state: nextState });
  assertAuditMatchesPlan({ audit, plan });

  if (
    audit.eventType !== "transport_attempt_planned" ||
    audit.outcomeReference !== undefined ||
    audit.occurredAt !== plan.plannedAt ||
    audit.decisionReason !== "channel_permit_valid_and_attempt_available"
  ) {
    throw new TypeError(
      "attempt-planned persistence contains an invalid planning audit.",
    );
  }

  return { previousState, nextState, plan, audit };
}

function expectedObservationAuditEvent(input: {
  readonly observation: BackgroundAlertTransportObservation;
  readonly nextState: BackgroundAlertTransportLifecycleState;
}): BackgroundAlertTransportAuditEnvelope["eventType"] {
  switch (input.observation.outcome) {
    case "provider_acknowledged":
      if (input.nextState.status !== "provider_acknowledged") {
        throw new TypeError(
          "provider acknowledgement does not match next transport state.",
        );
      }
      return "transport_provider_acknowledged";

    case "transport_unknown":
      if (input.nextState.status !== "ambiguous_manual_review") {
        throw new TypeError(
          "ambiguous transport does not match next transport state.",
        );
      }
      return "transport_ambiguous_manual_review";

    case "terminal_failure":
      if (input.nextState.status !== "terminal_failed") {
        throw new TypeError(
          "terminal transport failure does not match next transport state.",
        );
      }
      return "transport_terminal_failed";

    case "retryable_failure":
      if (input.nextState.status === "retry_wait") {
        return "transport_retry_scheduled";
      }
      if (
        input.nextState.status === "terminal_failed" &&
        input.nextState.terminalReason === "retry_attempt_limit_exhausted"
      ) {
        return "transport_retry_exhausted";
      }
      throw new TypeError(
        "retryable transport failure does not match next transport state.",
      );

    default:
      throw new TypeError("transport observation outcome is unsupported.");
  }
}

function validateObservationTransition(input: {
  readonly previousState: BackgroundAlertTransportLifecycleState;
  readonly plan: BackgroundAlertTransportAttemptPlan;
  readonly observation: BackgroundAlertTransportObservation;
  readonly result: BackgroundAlertTransportObservationResult;
}): {
  readonly previousState: BackgroundAlertTransportLifecycleState;
  readonly nextState: BackgroundAlertTransportLifecycleState;
  readonly plan: BackgroundAlertTransportAttemptPlan;
  readonly observation: BackgroundAlertTransportObservation;
  readonly audit: BackgroundAlertTransportAuditEnvelope;
} {
  const previousState = validateBackgroundAlertTransportLifecycleState(
    input.previousState,
  );
  const nextState = validateBackgroundAlertTransportLifecycleState(
    input.result.state,
  );
  const plan = validatePlan(input.plan);
  const observation = validateObservation(input.observation);
  const audit = validateAudit(input.result.audit);

  if (!sameBinding(previousState, nextState)) {
    throw new TypeError(
      "transport persistence transition changes account/intent/episode binding.",
    );
  }
  if (previousState.status !== "attempt_planned") {
    throw new TypeError(
      "observation persistence requires attempt_planned previous state.",
    );
  }
  assertPlanMatchesState({ plan, state: previousState });

  if (
    nextState.attemptsPlanned !== previousState.attemptsPlanned ||
    nextState.channel !== previousState.channel ||
    nextState.policySnapshotReference !==
      previousState.policySnapshotReference
  ) {
    throw new TypeError(
      "observation persistence changes attempt/channel/policy binding.",
    );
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

  assertAuditMatchesPlan({ audit, plan });
  const expectedEvent = expectedObservationAuditEvent({
    observation,
    nextState,
  });
  if (
    audit.eventType !== expectedEvent ||
    audit.outcomeReference !== observation.outcomeReference ||
    audit.occurredAt !== observation.observedAt
  ) {
    throw new TypeError(
      "transport observation audit does not match normalized outcome.",
    );
  }
  if (nextState.lastOutcomeReference !== observation.outcomeReference) {
    throw new TypeError(
      "transport next state does not bind the observation outcome reference.",
    );
  }
  if (
    (nextState.status === "terminal_failed" ||
      nextState.status === "ambiguous_manual_review") &&
    nextState.terminalAt !== observation.observedAt
  ) {
    throw new TypeError(
      "terminal transport state timestamp does not match observation evidence.",
    );
  }
  if (
    nextState.status === "retry_wait" &&
    iso8601TimestampMs(
      nextState.nextAttemptNotBefore!,
      "nextState.nextAttemptNotBefore",
    ) <= iso8601TimestampMs(observation.observedAt, "observation.observedAt")
  ) {
    throw new TypeError(
      "retry_wait state must schedule a future retry timestamp.",
    );
  }

  if (observation.outcome === "provider_acknowledged") {
    if (
      nextState.providerAcknowledgementReference !==
        observation.providerAcknowledgementReference ||
      nextState.providerAcknowledgedAt !== observation.observedAt
    ) {
      throw new TypeError(
        "provider acknowledgement evidence does not match next state.",
      );
    }
    if (
      audit.decisionReason !==
      "provider_acknowledged_transport_not_end_user_delivery"
    ) {
      throw new TypeError(
        "provider acknowledgement audit reason is invalid.",
      );
    }
  }

  if (observation.outcome === "transport_unknown") {
    if (
      nextState.terminalReason !==
        "transport_outcome_ambiguous_no_automatic_retry" ||
      audit.decisionReason !== "ambiguous_transport_must_not_auto_retry"
    ) {
      throw new TypeError(
        "ambiguous transport evidence does not match manual-review semantics.",
      );
    }
  }

  if (
    observation.outcome === "terminal_failure" &&
    (nextState.terminalReason !== observation.failureCode ||
      audit.decisionReason !== observation.failureCode)
  ) {
    throw new TypeError(
      "terminal failure code does not match transport state/audit.",
    );
  }

  if (
    observation.outcome === "retryable_failure" &&
    nextState.status === "retry_wait" &&
    audit.decisionReason !== observation.failureCode
  ) {
    throw new TypeError(
      "retryable failure code does not match transport audit.",
    );
  }

  if (
    observation.outcome === "retryable_failure" &&
    nextState.status === "terminal_failed" &&
    audit.decisionReason !== "retry_attempt_limit_exhausted"
  ) {
    throw new TypeError(
      "retry exhaustion audit reason is invalid.",
    );
  }

  return { previousState, nextState, plan, observation, audit };
}

function createOutcomeReceipt(input: {
  readonly accountScopeReference: string;
  readonly deliveryIntentReference: string;
  readonly observation: BackgroundAlertTransportObservation;
}): BackgroundAlertTransportOutcomeReceipt {
  return Object.freeze({
    receiptVersion:
      "nivedge-background-alert-transport-outcome-receipt-v1" as const,
    outcomeReference: input.observation.outcomeReference,
    attemptReference: input.observation.attemptReference,
    accountScopeReference: input.accountScopeReference,
    deliveryIntentReference: input.deliveryIntentReference,
    observedAt: input.observation.observedAt,
    outcome: input.observation.outcome,
    ...(input.observation.providerAcknowledgementReference === undefined
      ? {}
      : {
          providerAcknowledgementReference:
            input.observation.providerAcknowledgementReference,
        }),
    ...(input.observation.failureCode === undefined
      ? {}
      : { failureCode: input.observation.failureCode }),
  });
}

function createCommand(input: {
  readonly transitionKind: "attempt_planned" | "observation_applied";
  readonly occurredAt: string;
  readonly previousState: BackgroundAlertTransportLifecycleState;
  readonly nextState: BackgroundAlertTransportLifecycleState;
  readonly plan?: BackgroundAlertTransportAttemptPlan;
  readonly observation?: BackgroundAlertTransportObservation;
  readonly audit: BackgroundAlertTransportAuditEnvelope;
}): BackgroundAlertTransportPersistenceCommand {
  const occurredAt = requireIso8601Timestamp(input.occurredAt, "occurredAt");
  const occurredAtMs = iso8601TimestampMs(occurredAt, "occurredAt");
  if (
    iso8601TimestampMs(input.audit.occurredAt, "audit.occurredAt") >
    occurredAtMs
  ) {
    throw new TypeError(
      "transport persistence command cannot precede audit evidence.",
    );
  }
  if (
    input.plan !== undefined &&
    iso8601TimestampMs(input.plan.plannedAt, "plan.plannedAt") > occurredAtMs
  ) {
    throw new TypeError(
      "transport persistence command cannot precede attempt-plan evidence.",
    );
  }
  if (
    input.observation !== undefined &&
    iso8601TimestampMs(
      input.observation.observedAt,
      "observation.observedAt",
    ) > occurredAtMs
  ) {
    throw new TypeError(
      "transport persistence command cannot precede observation evidence.",
    );
  }

  const accountScopeReference = input.previousState.accountScopeReference;
  const deliveryIntentReference = input.previousState.deliveryIntentReference;
  const previousSnapshotReference =
    backgroundAlertTransportStateSnapshotReference(input.previousState);

  const commandReference =
    `nivedge-background-alert-transport-persistence-command-v1:${hashCanonical(
      "nivedge-background-alert-transport-persistence-command-v1",
      {
        transitionKind: input.transitionKind,
        accountScopeReference,
        deliveryIntentReference,
        occurredAt,
        previousSnapshotReference,
        nextState: input.nextState,
        plan: input.plan ?? null,
        observation: input.observation ?? null,
        audit: input.audit,
      },
    )}`;

  const receipt: BackgroundAlertTransportPersistenceCommandReceipt =
    Object.freeze({
      receiptVersion:
        "nivedge-background-alert-transport-persistence-receipt-v1" as const,
      commandReference,
      transitionKind: input.transitionKind,
      accountScopeReference,
      deliveryIntentReference,
      occurredAt,
    });

  const preconditions: BackgroundAlertTransportPersistencePrecondition[] = [
    Object.freeze({
      kind: "command_receipt_absent" as const,
      commandReference,
    }),
    Object.freeze({
      kind: "delivery_intent_reference_exists" as const,
      accountScopeReference,
      deliveryIntentReference,
    }),
    ...(input.transitionKind === "attempt_planned" &&
    input.previousState.status === "ready"
      ? [
          Object.freeze({
            kind: "transport_state_absent" as const,
            accountScopeReference,
            deliveryIntentReference,
          }),
        ]
      : [
          Object.freeze({
            kind: "transport_state_matches" as const,
            accountScopeReference,
            deliveryIntentReference,
            expectedSnapshotReference: previousSnapshotReference,
          }),
        ]),
    ...(input.plan === undefined
      ? []
      : input.transitionKind === "attempt_planned"
        ? [
            Object.freeze({
              kind: "transport_attempt_reference_absent" as const,
              accountScopeReference,
              deliveryIntentReference,
              attemptReference: input.plan.attemptReference,
            }),
          ]
        : [
            Object.freeze({
              kind: "transport_attempt_reference_exists" as const,
              accountScopeReference,
              deliveryIntentReference,
              attemptReference: input.plan.attemptReference,
            }),
          ]),
    ...(input.observation === undefined
      ? []
      : [
          Object.freeze({
            kind: "transport_outcome_reference_absent" as const,
            outcomeReference: input.observation.outcomeReference,
          }),
        ]),
    Object.freeze({
      kind: "transport_audit_reference_absent" as const,
      auditReference: input.audit.auditReference,
    }),
  ];

  const writes: BackgroundAlertTransportPersistenceWrite[] = [
    Object.freeze({
      kind: "replace_transport_state" as const,
      state: input.nextState,
    }),
    ...(input.transitionKind === "attempt_planned" && input.plan !== undefined
      ? [
          Object.freeze({
            kind: "insert_transport_attempt" as const,
            plan: input.plan,
          }),
        ]
      : []),
    ...(input.observation === undefined
      ? []
      : [
          Object.freeze({
            kind: "record_transport_outcome" as const,
            receipt: createOutcomeReceipt({
              accountScopeReference,
              deliveryIntentReference,
              observation: input.observation,
            }),
          }),
        ]),
    Object.freeze({
      kind: "append_transport_audit" as const,
      audit: input.audit,
    }),
    Object.freeze({
      kind: "record_command_receipt" as const,
      receipt,
    }),
  ];

  return Object.freeze({
    commandVersion:
      "nivedge-background-alert-transport-persistence-command-v1" as const,
    commandReference,
    transitionKind: input.transitionKind,
    accountScopeReference,
    deliveryIntentReference,
    occurredAt,
    atomicity: "all_or_nothing" as const,
    retrySemantics: "receipt_idempotent" as const,
    conflictSemantics: "reload_and_recompute" as const,
    preconditions: Object.freeze(preconditions),
    writes: Object.freeze(writes),
    databaseExecutedByContract: false as const,
    transportExecutedByContract: false as const,
    userDeliveryConfirmed: false as const,
    orderExecutionAllowed: false as const,
  });
}

export function createBackgroundAlertTransportPlanPersistenceCommand(input: {
  readonly occurredAt: string;
  readonly previousState: BackgroundAlertTransportLifecycleState;
  readonly result: BackgroundAlertTransportPlanResult;
}): BackgroundAlertTransportPersistenceCommand {
  const validated = validatePlanTransition({
    previousState: input.previousState,
    result: input.result,
  });
  return createCommand({
    transitionKind: "attempt_planned",
    occurredAt: input.occurredAt,
    previousState: validated.previousState,
    nextState: validated.nextState,
    plan: validated.plan,
    audit: validated.audit,
  });
}

export function createBackgroundAlertTransportObservationPersistenceCommand(
  input: {
    readonly occurredAt: string;
    readonly previousState: BackgroundAlertTransportLifecycleState;
    readonly plan: BackgroundAlertTransportAttemptPlan;
    readonly observation: BackgroundAlertTransportObservation;
    readonly result: BackgroundAlertTransportObservationResult;
  },
): BackgroundAlertTransportPersistenceCommand {
  const validated = validateObservationTransition(input);
  return createCommand({
    transitionKind: "observation_applied",
    occurredAt: input.occurredAt,
    previousState: validated.previousState,
    nextState: validated.nextState,
    plan: validated.plan,
    observation: validated.observation,
    audit: validated.audit,
  });
}
