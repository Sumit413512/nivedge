/// <reference types="node" />
import { createHash } from "node:crypto";
import {
  readPriceAlertTarget,
  readWatchInstrumentKey,
  type PriceAlertDirection,
} from "./browser-market-monitoring";
import {
  validateBackgroundAlertEvaluationState,
  type BackgroundAlertDeliveryIntent,
  type BackgroundAlertEvaluationAuditEnvelope,
  type BackgroundAlertEvaluationCycleResult,
  type BackgroundAlertEvaluationState,
} from "./background-alert-evaluation";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText,
} from "../../domain/validation";

export type BackgroundAlertPersistencePrecondition =
  | {
      readonly kind: "command_receipt_absent";
      readonly commandReference: string;
    }
  | {
      readonly kind: "evaluation_state_matches";
      readonly accountScopeReference: string;
      readonly expectedSnapshotReference: string;
    }
  | {
      readonly kind: "delivery_intent_reference_absent";
      readonly deliveryIntentReference: string;
    }
  | {
      readonly kind: "audit_reference_absent";
      readonly auditReference: string;
    };

export type BackgroundAlertPersistenceWrite =
  | {
      readonly kind: "replace_evaluation_state";
      readonly state: BackgroundAlertEvaluationState;
    }
  | {
      readonly kind: "insert_delivery_intent";
      readonly intent: BackgroundAlertDeliveryIntent;
    }
  | {
      readonly kind: "append_evaluation_audit";
      readonly audit: BackgroundAlertEvaluationAuditEnvelope;
    }
  | {
      readonly kind: "record_command_receipt";
      readonly receipt: BackgroundAlertPersistenceCommandReceipt;
    };

export interface BackgroundAlertPersistenceCommandReceipt {
  readonly receiptVersion: "nivedge-background-alert-persistence-receipt-v1";
  readonly commandReference: string;
  readonly accountScopeReference: string;
  readonly cycleReference: string;
  readonly occurredAt: string;
}

export interface BackgroundAlertPersistenceCommand {
  readonly commandVersion: "nivedge-background-alert-persistence-command-v1";
  readonly commandReference: string;
  readonly accountScopeReference: string;
  readonly cycleReference: string;
  readonly occurredAt: string;
  readonly atomicity: "all_or_nothing";
  readonly retrySemantics: "receipt_idempotent";
  readonly conflictSemantics: "reload_and_recompute";
  readonly preconditions: readonly BackgroundAlertPersistencePrecondition[];
  readonly writes: readonly BackgroundAlertPersistenceWrite[];
  readonly transportExecuted: false;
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
const maxAuditEnvelopesPerCycle = 500;
const maxDeliveryIntentsPerCycle = 100;

const supportedAuditEventTypes = new Set<string>([
  "alert_evaluation_deferred_capacity",
  "alert_disabled",
  "alert_unavailable",
  "alert_waiting",
  "alert_rearmed",
  "alert_trigger_started",
  "alert_trigger_deduplicated",
  "alert_delivery_deferred_intent",
  "alert_delivery_deferred_rate",
  "alert_delivery_planned",
]);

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

function requireDirection(
  value: BackgroundAlertDeliveryIntent["direction"],
): PriceAlertDirection {
  if (value !== "above" && value !== "below") {
    throw new TypeError("intent.direction is invalid.");
  }
  return value;
}

export function backgroundAlertEvaluationStateSnapshotReference(
  rawState: BackgroundAlertEvaluationState,
): string {
  const state = validateBackgroundAlertEvaluationState(rawState);
  return `nivedge-background-alert-state-snapshot-v1:${hashCanonical(
    "nivedge-background-alert-state-snapshot-v1",
    state,
  )}`;
}

function validateDeliveryIntent(input: {
  readonly rawIntent: BackgroundAlertDeliveryIntent;
  readonly accountScopeReference: string;
  readonly nextState: BackgroundAlertEvaluationState;
}): BackgroundAlertDeliveryIntent {
  const intent = input.rawIntent;
  const deliveryIntentReference = requireOpaqueReference(
    intent.deliveryIntentReference,
    "intent.deliveryIntentReference",
  );
  const episodeReference = requireOpaqueReference(
    intent.episodeReference,
    "intent.episodeReference",
  );
  const accountScopeReference = requireOpaqueReference(
    intent.accountScopeReference,
    "intent.accountScopeReference",
  );
  if (accountScopeReference !== input.accountScopeReference) {
    throw new TypeError("Delivery intent belongs to another account scope.");
  }
  const alertId = requireOpaqueReference(intent.alertId, "intent.alertId");
  const instrumentKey = readWatchInstrumentKey(intent.instrumentKey);
  if (instrumentKey === null) {
    throw new TypeError("Delivery intent instrument is unsupported.");
  }
  const direction = requireDirection(intent.direction);
  const target = readPriceAlertTarget(intent.target);
  const currentPrice = readPriceAlertTarget(intent.currentPrice);
  if (target === null || currentPrice === null) {
    throw new TypeError("Delivery intent price fields are invalid.");
  }
  const observedAt = requireIso8601Timestamp(
    intent.observedAt,
    "intent.observedAt",
  );
  const evaluatedAt = requireIso8601Timestamp(
    intent.evaluatedAt,
    "intent.evaluatedAt",
  );
  const sourceReference = requireOpaqueReference(
    intent.sourceReference,
    "intent.sourceReference",
  );

  const episode = input.nextState.episodes.find(
    (item) => item.alertId === alertId,
  );
  if (
    episode === undefined ||
    episode.deliveryState !== "planned" ||
    episode.episodeReference !== episodeReference ||
    episode.deliveryIntentReference !== deliveryIntentReference
  ) {
    throw new TypeError(
      "Delivery intent does not match a planned trigger episode in the next state.",
    );
  }

  return Object.freeze({
    deliveryIntentReference,
    episodeReference,
    accountScopeReference,
    alertId,
    instrumentKey,
    direction,
    target,
    currentPrice,
    observedAt,
    evaluatedAt,
    sourceReference,
  });
}

function validateAuditEnvelope(input: {
  readonly rawAudit: BackgroundAlertEvaluationAuditEnvelope;
  readonly accountScopeReference: string;
  readonly cycleReference: string;
}): BackgroundAlertEvaluationAuditEnvelope {
  const audit = input.rawAudit;
  if (audit.auditVersion !== "nivedge-background-alert-audit-v1") {
    throw new TypeError("Background alert audit version is unsupported.");
  }
  if (
    audit.transportExecuted !== false ||
    audit.orderExecutionAllowed !== false
  ) {
    throw new TypeError(
      "Background alert audit violates transport/execution safety invariants.",
    );
  }
  if (!supportedAuditEventTypes.has(audit.eventType)) {
    throw new TypeError("Background alert audit event type is unsupported.");
  }
  if (
    audit.instrumentKey !== undefined &&
    readWatchInstrumentKey(audit.instrumentKey) === null
  ) {
    throw new TypeError("Background alert audit instrument is unsupported.");
  }
  const accountScopeReference = requireOpaqueReference(
    audit.accountScopeReference,
    "audit.accountScopeReference",
  );
  const cycleReference = requireOpaqueReference(
    audit.cycleReference,
    "audit.cycleReference",
  );
  if (
    accountScopeReference !== input.accountScopeReference ||
    cycleReference !== input.cycleReference
  ) {
    throw new TypeError(
      "Background alert audit does not bind the persistence account/cycle.",
    );
  }

  return Object.freeze({
    ...audit,
    auditReference: requireOpaqueReference(
      audit.auditReference,
      "audit.auditReference",
    ),
    cycleReference,
    occurredAt: requireIso8601Timestamp(audit.occurredAt, "audit.occurredAt"),
    accountScopeReference,
    policyReference: requireOpaqueReference(
      audit.policyReference,
      "audit.policyReference",
    ),
    alertId: requireOpaqueReference(audit.alertId, "audit.alertId"),
    ...(audit.alertDefinitionReference === undefined
      ? {}
      : {
          alertDefinitionReference: requireOpaqueReference(
            audit.alertDefinitionReference,
            "audit.alertDefinitionReference",
          ),
        }),
    ...(audit.episodeReference === undefined
      ? {}
      : {
          episodeReference: requireOpaqueReference(
            audit.episodeReference,
            "audit.episodeReference",
          ),
        }),
    ...(audit.deliveryIntentReference === undefined
      ? {}
      : {
          deliveryIntentReference: requireOpaqueReference(
            audit.deliveryIntentReference,
            "audit.deliveryIntentReference",
          ),
        }),
    ...(audit.observationReference === undefined
      ? {}
      : {
          observationReference: requireOpaqueReference(
            audit.observationReference,
            "audit.observationReference",
          ),
        }),
    ...(audit.decisionReason === undefined
      ? {}
      : {
          decisionReason: requireOpaqueReference(
            audit.decisionReason,
            "audit.decisionReason",
          ),
        }),
    transportExecuted: false,
    orderExecutionAllowed: false,
  });
}

export function createBackgroundAlertPersistenceCommand(input: {
  readonly cycleReference: string;
  readonly occurredAt: string;
  readonly previousState: BackgroundAlertEvaluationState;
  readonly result: BackgroundAlertEvaluationCycleResult;
}): BackgroundAlertPersistenceCommand {
  const cycleReference = requireOpaqueReference(
    input.cycleReference,
    "cycleReference",
  );
  const occurredAt = requireIso8601Timestamp(input.occurredAt, "occurredAt");
  const previousState = validateBackgroundAlertEvaluationState(
    input.previousState,
  );
  const nextState = validateBackgroundAlertEvaluationState(input.result.state);
  const accountScopeReference = requireOpaqueReference(
    previousState.accountScopeReference,
    "previousState.accountScopeReference",
  );

  if (nextState.accountScopeReference !== accountScopeReference) {
    throw new TypeError(
      "Previous and next background alert state bind different account scopes.",
    );
  }
  if (input.result.deliveryIntents.length > maxDeliveryIntentsPerCycle) {
    throw new RangeError(
      "Background alert persistence exceeds its delivery-intent cycle limit.",
    );
  }
  if (input.result.audit.length > maxAuditEnvelopesPerCycle) {
    throw new RangeError(
      "Background alert persistence exceeds its audit-envelope cycle limit.",
    );
  }

  const deliveryIntentReferences = new Set<string>();
  const deliveryIntents = input.result.deliveryIntents.map((rawIntent) => {
    const intent = validateDeliveryIntent({
      rawIntent,
      accountScopeReference,
      nextState,
    });
    if (deliveryIntentReferences.has(intent.deliveryIntentReference)) {
      throw new TypeError(
        "Background alert persistence contains duplicate delivery-intent references.",
      );
    }
    deliveryIntentReferences.add(intent.deliveryIntentReference);
    return intent;
  });

  const auditReferences = new Set<string>();
  const audit = input.result.audit.map((rawAudit) => {
    const envelope = validateAuditEnvelope({
      rawAudit,
      accountScopeReference,
      cycleReference,
    });
    if (auditReferences.has(envelope.auditReference)) {
      throw new TypeError(
        "Background alert persistence contains duplicate audit references.",
      );
    }
    auditReferences.add(envelope.auditReference);
    return envelope;
  });

  const occurredAtMs = iso8601TimestampMs(occurredAt, "occurredAt");
  for (const intent of deliveryIntents) {
    if (
      iso8601TimestampMs(intent.evaluatedAt, "intent.evaluatedAt") >
      occurredAtMs
    ) {
      throw new TypeError(
        "Persistence command cannot precede delivery-intent evaluation evidence.",
      );
    }
  }
  for (const envelope of audit) {
    if (
      iso8601TimestampMs(envelope.occurredAt, "audit.occurredAt") >
      occurredAtMs
    ) {
      throw new TypeError(
        "Persistence command cannot precede audit evidence.",
      );
    }
  }

  const previousStateSnapshotReference =
    backgroundAlertEvaluationStateSnapshotReference(previousState);
  const commandReference =
    `nivedge-background-alert-persistence-command-v1:${hashCanonical(
      "nivedge-background-alert-persistence-command-v1",
      {
        accountScopeReference,
        cycleReference,
        occurredAt,
        previousStateSnapshotReference,
        nextState,
        deliveryIntents,
        audit,
      },
    )}`;

  const receipt: BackgroundAlertPersistenceCommandReceipt = Object.freeze({
    receiptVersion: "nivedge-background-alert-persistence-receipt-v1",
    commandReference,
    accountScopeReference,
    cycleReference,
    occurredAt,
  });

  const preconditions: BackgroundAlertPersistencePrecondition[] = [
    Object.freeze({
      kind: "command_receipt_absent" as const,
      commandReference,
    }),
    Object.freeze({
      kind: "evaluation_state_matches" as const,
      accountScopeReference,
      expectedSnapshotReference: previousStateSnapshotReference,
    }),
    ...deliveryIntents.map((intent) =>
      Object.freeze({
        kind: "delivery_intent_reference_absent" as const,
        deliveryIntentReference: intent.deliveryIntentReference,
      }),
    ),
    ...audit.map((envelope) =>
      Object.freeze({
        kind: "audit_reference_absent" as const,
        auditReference: envelope.auditReference,
      }),
    ),
  ];

  const writes: BackgroundAlertPersistenceWrite[] = [
    Object.freeze({
      kind: "replace_evaluation_state" as const,
      state: nextState,
    }),
    ...deliveryIntents.map((intent) =>
      Object.freeze({
        kind: "insert_delivery_intent" as const,
        intent,
      }),
    ),
    ...audit.map((envelope) =>
      Object.freeze({
        kind: "append_evaluation_audit" as const,
        audit: envelope,
      }),
    ),
    Object.freeze({
      kind: "record_command_receipt" as const,
      receipt,
    }),
  ];

  return Object.freeze({
    commandVersion: "nivedge-background-alert-persistence-command-v1" as const,
    commandReference,
    accountScopeReference,
    cycleReference,
    occurredAt,
    atomicity: "all_or_nothing" as const,
    retrySemantics: "receipt_idempotent" as const,
    conflictSemantics: "reload_and_recompute" as const,
    preconditions: Object.freeze(preconditions),
    writes: Object.freeze(writes),
    transportExecuted: false as const,
    orderExecutionAllowed: false as const,
  });
}
