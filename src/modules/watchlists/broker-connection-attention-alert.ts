/// <reference types="node" />
import { createHash } from "node:crypto";
import {
  brokerCapabilities,
  brokerConnectionStatuses,
  type BrokerCapability,
  type BrokerConnectionStatus,
  type BrokerConnectionSummary,
} from "../../domain/broker";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText,
} from "../../domain/validation";
import {
  validateBackgroundAlertEvaluationState,
  type BackgroundAlertEvaluationAuditEnvelope,
  type BackgroundAlertEvaluationState,
} from "./background-alert-evaluation";
import type { BackgroundAlertTransportIntent } from "./background-alert-transport-intent";
import {
  evaluateBackgroundDomainAlertCondition,
  type BackgroundDomainAlertCondition,
  type BackgroundDomainAlertReferenceFactory,
} from "./background-domain-alert-condition";

export const brokerConnectionAttentionKinds = [
  "reauthorization_required",
  "degraded",
  "disconnected",
  "revoked",
  "sync_missing",
  "sync_stale",
] as const;

export type BrokerConnectionAttentionKind =
  (typeof brokerConnectionAttentionKinds)[number];

export interface BrokerConnectionUnexpectedDisruptionEvidence {
  readonly evidenceVersion:
    "nivedge-broker-connection-disruption-evidence-v1";
  readonly kind: "disconnected" | "revoked";
  readonly observedAt: string;
  readonly sourceReference: string;
}

export interface BrokerConnectionAttentionSnapshot {
  readonly snapshotVersion:
    "nivedge-broker-connection-attention-snapshot-v1";
  readonly connection: BrokerConnectionSummary;
  readonly observedAt: string;
  readonly sourceReference: string;
  readonly unexpectedDisruption?: BrokerConnectionUnexpectedDisruptionEvidence;
}

export interface BrokerConnectionAttentionAlertPolicy {
  readonly policyReference: string;
  readonly maximumSnapshotAgeSeconds: number;
  readonly maximumActiveSyncAgeSeconds: number;
}

export interface BrokerConnectionAttentionEvaluationResult {
  readonly state: BackgroundAlertEvaluationState;
  readonly deliveryIntents: readonly BackgroundAlertTransportIntent[];
  readonly audit: readonly BackgroundAlertEvaluationAuditEnvelope[];
  readonly snapshot: BrokerConnectionAttentionSnapshot;
  readonly attentionKind: BrokerConnectionAttentionKind | null;
  readonly availability: "fresh" | "stale" | "future";
}

const maxReferenceLength = 256;
const maxSnapshotAgeSecondsLimit = 24 * 60 * 60;
const maxActiveSyncAgeSecondsLimit = 30 * 24 * 60 * 60;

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

function requireBoundedPositiveInteger(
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

function normalizePolicy(
  policy: BrokerConnectionAttentionAlertPolicy,
): BrokerConnectionAttentionAlertPolicy {
  return Object.freeze({
    policyReference: requireOpaqueReference(
      policy.policyReference,
      "policy.policyReference",
    ),
    maximumSnapshotAgeSeconds: requireBoundedPositiveInteger(
      policy.maximumSnapshotAgeSeconds,
      "policy.maximumSnapshotAgeSeconds",
      maxSnapshotAgeSecondsLimit,
    ),
    maximumActiveSyncAgeSeconds: requireBoundedPositiveInteger(
      policy.maximumActiveSyncAgeSeconds,
      "policy.maximumActiveSyncAgeSeconds",
      maxActiveSyncAgeSecondsLimit,
    ),
  });
}

function normalizeCapabilities(
  capabilities: readonly BrokerCapability[],
): readonly BrokerCapability[] {
  if (
    !Array.isArray(capabilities) ||
    capabilities.length > brokerCapabilities.length
  ) {
    throw new TypeError("connection.capabilities is invalid.");
  }
  const allowed = new Set<string>(brokerCapabilities);
  const seen = new Set<string>();
  const normalized: BrokerCapability[] = [];
  for (const raw of capabilities) {
    if (
      typeof raw !== "string" ||
      !allowed.has(raw) ||
      seen.has(raw)
    ) {
      throw new TypeError("connection.capabilities is invalid.");
    }
    seen.add(raw);
    normalized.push(raw as BrokerCapability);
  }
  return Object.freeze(normalized.sort());
}

function normalizeStatus(value: BrokerConnectionStatus):
  BrokerConnectionStatus {
  if (!(brokerConnectionStatuses as readonly string[]).includes(value)) {
    throw new TypeError("connection.status is unsupported.");
  }
  return value;
}

export function createBrokerConnectionAttentionSnapshot(
  input: BrokerConnectionAttentionSnapshot,
): BrokerConnectionAttentionSnapshot {
  if (
    input.snapshotVersion !==
    "nivedge-broker-connection-attention-snapshot-v1"
  ) {
    throw new TypeError("broker connection attention snapshot version is unsupported.");
  }
  if (
    input.connection === null ||
    typeof input.connection !== "object" ||
    Array.isArray(input.connection)
  ) {
    throw new TypeError("connection is invalid.");
  }

  const id = requireOpaqueReference(input.connection.id, "connection.id");
  const brokerCode = requireOpaqueReference(
    input.connection.brokerCode,
    "connection.brokerCode",
  );
  const status = normalizeStatus(input.connection.status);
  const capabilities = normalizeCapabilities(input.connection.capabilities);
  if (typeof input.connection.requiresReauthorization !== "boolean") {
    throw new TypeError("connection.requiresReauthorization must be boolean.");
  }
  if (
    status === "reauthorization_required" &&
    input.connection.requiresReauthorization !== true
  ) {
    throw new TypeError(
      "reauthorization_required status requires requiresReauthorization.",
    );
  }

  const observedAt = requireIso8601Timestamp(
    input.observedAt,
    "snapshot.observedAt",
  );
  const lastSuccessfulSyncAt =
    input.connection.lastSuccessfulSyncAt === undefined
      ? undefined
      : requireIso8601Timestamp(
          input.connection.lastSuccessfulSyncAt,
          "connection.lastSuccessfulSyncAt",
        );
  if (
    lastSuccessfulSyncAt !== undefined &&
    iso8601TimestampMs(
      lastSuccessfulSyncAt,
      "connection.lastSuccessfulSyncAt",
    ) >
      iso8601TimestampMs(observedAt, "snapshot.observedAt")
  ) {
    throw new TypeError(
      "connection.lastSuccessfulSyncAt cannot be later than snapshot.observedAt.",
    );
  }

  const unexpectedDisruption =
    input.unexpectedDisruption === undefined
      ? undefined
      : (() => {
          const evidence = input.unexpectedDisruption;
          if (
            evidence.evidenceVersion !==
            "nivedge-broker-connection-disruption-evidence-v1"
          ) {
            throw new TypeError(
              "broker connection disruption evidence version is unsupported.",
            );
          }
          if (
            evidence.kind !== "disconnected" &&
            evidence.kind !== "revoked"
          ) {
            throw new TypeError(
              "broker connection disruption evidence kind is unsupported.",
            );
          }
          if (evidence.kind !== status) {
            throw new TypeError(
              "broker connection disruption evidence must match connection.status.",
            );
          }
          const disruptionObservedAt = requireIso8601Timestamp(
            evidence.observedAt,
            "snapshot.unexpectedDisruption.observedAt",
          );
          if (
            iso8601TimestampMs(
              disruptionObservedAt,
              "snapshot.unexpectedDisruption.observedAt",
            ) > iso8601TimestampMs(observedAt, "snapshot.observedAt")
          ) {
            throw new TypeError(
              "broker connection disruption evidence cannot postdate snapshot.observedAt.",
            );
          }
          return Object.freeze({
            evidenceVersion:
              "nivedge-broker-connection-disruption-evidence-v1" as const,
            kind: evidence.kind,
            observedAt: disruptionObservedAt,
            sourceReference: requireOpaqueReference(
              evidence.sourceReference,
              "snapshot.unexpectedDisruption.sourceReference",
            ),
          });
        })();

  if (
    unexpectedDisruption !== undefined &&
    status !== "disconnected" &&
    status !== "revoked"
  ) {
    throw new TypeError(
      "broker connection disruption evidence requires disconnected or revoked status.",
    );
  }

  return Object.freeze({
    snapshotVersion:
      "nivedge-broker-connection-attention-snapshot-v1" as const,
    connection: Object.freeze({
      id,
      brokerCode,
      status,
      capabilities,
      ...(lastSuccessfulSyncAt === undefined
        ? {}
        : { lastSuccessfulSyncAt }),
      requiresReauthorization: input.connection.requiresReauthorization,
    }),
    observedAt,
    sourceReference: requireOpaqueReference(
      input.sourceReference,
      "snapshot.sourceReference",
    ),
    ...(unexpectedDisruption === undefined
      ? {}
      : { unexpectedDisruption }),
  });
}

function snapshotAvailability(input: {
  readonly snapshot: BrokerConnectionAttentionSnapshot;
  readonly evaluatedAt: string;
  readonly maximumSnapshotAgeSeconds: number;
}): "fresh" | "stale" | "future" {
  const observedAtMs = iso8601TimestampMs(
    input.snapshot.observedAt,
    "snapshot.observedAt",
  );
  const evaluatedAtMs = iso8601TimestampMs(
    input.evaluatedAt,
    "evaluatedAt",
  );
  if (observedAtMs > evaluatedAtMs) return "future";
  if (
    evaluatedAtMs - observedAtMs >
    input.maximumSnapshotAgeSeconds * 1_000
  ) {
    return "stale";
  }
  return "fresh";
}

function currentAttentionKind(input: {
  readonly snapshot: BrokerConnectionAttentionSnapshot;
  readonly evaluatedAt: string;
  readonly maximumActiveSyncAgeSeconds: number;
}): BrokerConnectionAttentionKind | null {
  const connection = input.snapshot.connection;

  if (connection.status === "revoked") {
    return input.snapshot.unexpectedDisruption?.kind === "revoked"
      ? "revoked"
      : null;
  }
  if (connection.status === "disconnected") {
    return input.snapshot.unexpectedDisruption?.kind === "disconnected"
      ? "disconnected"
      : null;
  }
  if (
    connection.status === "reauthorization_required" ||
    connection.requiresReauthorization
  ) {
    return "reauthorization_required";
  }
  if (connection.status === "degraded") return "degraded";

  if (connection.status !== "active") return null;
  if (connection.lastSuccessfulSyncAt === undefined) {
    return "sync_missing";
  }
  const syncAgeMs =
    iso8601TimestampMs(input.evaluatedAt, "evaluatedAt") -
    iso8601TimestampMs(
      connection.lastSuccessfulSyncAt,
      "connection.lastSuccessfulSyncAt",
    );
  if (syncAgeMs > input.maximumActiveSyncAgeSeconds * 1_000) {
    return "sync_stale";
  }
  return null;
}

function alertPrefix(kind: BrokerConnectionAttentionKind): string {
  switch (kind) {
    case "reauthorization_required":
      return "broker-reauth";
    case "degraded":
      return "broker-degraded";
    case "disconnected":
      return "broker-disconnected";
    case "revoked":
      return "broker-revoked";
    case "sync_missing":
      return "broker-sync-missing";
    case "sync_stale":
      return "broker-sync-stale";
  }
}

function alertId(input: {
  readonly accountScopeReference: string;
  readonly connectionId: string;
  readonly kind: BrokerConnectionAttentionKind;
}): string {
  return `${alertPrefix(input.kind)}:${hashParts(
    "nivedge-broker-connection-attention-alert-id-v1",
    [
      input.accountScopeReference,
      input.connectionId,
      input.kind,
    ],
  ).slice(0, 48)}`;
}

function definitionReference(input: {
  readonly accountScopeReference: string;
  readonly snapshot: BrokerConnectionAttentionSnapshot;
  readonly kind: BrokerConnectionAttentionKind;
  readonly policy: BrokerConnectionAttentionAlertPolicy;
}): string {
  return `nivedge-broker-connection-attention-definition-v1:${hashParts(
    "nivedge-broker-connection-attention-definition-v1",
    [
      input.accountScopeReference,
      input.snapshot.connection.id,
      input.snapshot.connection.brokerCode,
      input.kind,
      input.policy.policyReference,
      input.kind === "sync_stale" || input.kind === "sync_missing"
        ? String(input.policy.maximumActiveSyncAgeSeconds)
        : "not-applicable",
    ],
  )}`;
}

function evidenceReference(input: {
  readonly snapshot: BrokerConnectionAttentionSnapshot;
  readonly kind: BrokerConnectionAttentionKind;
}): string {
  return `nivedge-broker-connection-attention-evidence-v1:${hashParts(
    "nivedge-broker-connection-attention-evidence-v1",
    [
      input.snapshot.connection.id,
      input.snapshot.connection.brokerCode,
      input.kind,
      input.snapshot.connection.status,
      String(input.snapshot.connection.requiresReauthorization),
      input.snapshot.connection.lastSuccessfulSyncAt ?? "no-successful-sync",
      input.snapshot.observedAt,
      input.snapshot.sourceReference,
      input.snapshot.unexpectedDisruption?.kind ?? "no-disruption-evidence",
      input.snapshot.unexpectedDisruption?.observedAt ?? "no-disruption-time",
      input.snapshot.unexpectedDisruption?.sourceReference ?? "no-disruption-source",
    ],
  )}`;
}

function episodeReference(input: {
  readonly accountScopeReference: string;
  readonly alertDefinitionReference: string;
  readonly firstTriggeredAt: string;
}): string {
  return `nivedge-broker-connection-attention-episode-v1:${hashParts(
    "nivedge-broker-connection-attention-episode-v1",
    [
      input.accountScopeReference,
      input.alertDefinitionReference,
      input.firstTriggeredAt,
    ],
  )}`;
}

function deliveryIntentReference(episode: string): string {
  return `nivedge-broker-connection-attention-delivery-intent-v1:${hashParts(
    "nivedge-broker-connection-attention-delivery-intent-v1",
    [episode],
  )}`;
}

const references: BackgroundDomainAlertReferenceFactory = Object.freeze({
  createEpisodeReference: episodeReference,
  createDeliveryIntentReference: deliveryIntentReference,
});

function triggerReason(kind: BrokerConnectionAttentionKind): string {
  switch (kind) {
    case "reauthorization_required":
      return "broker_reauthorization_required";
    case "degraded":
      return "broker_connection_degraded";
    case "disconnected":
      return "broker_connection_disconnected";
    case "revoked":
      return "broker_connection_revoked";
    case "sync_missing":
      return "broker_sync_missing";
    case "sync_stale":
      return "broker_sync_stale";
  }
}

function deliveryReason(kind: BrokerConnectionAttentionKind): string {
  return `${triggerReason(kind)}_transport_intent_ready`;
}

export function evaluateBrokerConnectionAttentionAlerts(input: {
  readonly accountScopeReference: string;
  readonly cycleReference: string;
  readonly evaluatedAt: string;
  readonly notificationIntent: boolean;
  readonly snapshot: BrokerConnectionAttentionSnapshot;
  readonly state: BackgroundAlertEvaluationState;
  readonly policy: BrokerConnectionAttentionAlertPolicy;
}): BrokerConnectionAttentionEvaluationResult {
  const accountScopeReference = requireOpaqueReference(
    input.accountScopeReference,
    "accountScopeReference",
  );
  const cycleReference = requireOpaqueReference(
    input.cycleReference,
    "cycleReference",
  );
  const evaluatedAt = requireIso8601Timestamp(
    input.evaluatedAt,
    "evaluatedAt",
  );
  if (typeof input.notificationIntent !== "boolean") {
    throw new TypeError("notificationIntent must be boolean.");
  }
  const snapshot = createBrokerConnectionAttentionSnapshot(input.snapshot);
  const policy = normalizePolicy(input.policy);
  let state = validateBackgroundAlertEvaluationState(input.state);
  if (state.accountScopeReference !== accountScopeReference) {
    throw new TypeError(
      "Background alert state is bound to another account scope.",
    );
  }

  const availability = snapshotAvailability({
    snapshot,
    evaluatedAt,
    maximumSnapshotAgeSeconds: policy.maximumSnapshotAgeSeconds,
  });
  const attentionKind =
    availability === "fresh"
      ? currentAttentionKind({
          snapshot,
          evaluatedAt,
          maximumActiveSyncAgeSeconds:
            policy.maximumActiveSyncAgeSeconds,
        })
      : null;

  const audit: BackgroundAlertEvaluationAuditEnvelope[] = [];
  const deliveryIntents: BackgroundAlertTransportIntent[] = [];

  for (const kind of brokerConnectionAttentionKinds) {
    const currentAlertId = alertId({
      accountScopeReference,
      connectionId: snapshot.connection.id,
      kind,
    });
    const alertDefinitionReference = definitionReference({
      accountScopeReference,
      snapshot,
      kind,
      policy,
    });

    let condition: BackgroundDomainAlertCondition;
    if (availability !== "fresh") {
      condition = {
        status: "unavailable",
        reason:
          availability === "future"
            ? "broker_connection_snapshot_from_future"
            : "broker_connection_snapshot_stale",
      };
    } else if (attentionKind === kind) {
      condition = {
        status: "triggered",
        triggeredAt: snapshot.observedAt,
        triggerEvidenceReference: evidenceReference({
          snapshot,
          kind,
        }),
        triggerReason: triggerReason(kind),
        deliveryReason: deliveryReason(kind),
      };
    } else {
      condition = {
        status: "inactive",
        reason: "broker_connection_attention_cleared",
      };
    }

    const transition = evaluateBackgroundDomainAlertCondition({
      accountScopeReference,
      cycleReference,
      evaluatedAt,
      notificationIntent: input.notificationIntent,
      policyReference: policy.policyReference,
      alertId: currentAlertId,
      alertDefinitionReference,
      state,
      condition,
      references,
    });
    state = transition.state;
    audit.push(...transition.audit);
    if (transition.deliveryIntent !== undefined) {
      deliveryIntents.push(transition.deliveryIntent);
    }
  }

  return Object.freeze({
    state,
    deliveryIntents: Object.freeze(deliveryIntents),
    audit: Object.freeze(audit),
    snapshot,
    attentionKind,
    availability,
  });
}
