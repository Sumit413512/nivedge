/// <reference types="node" />
import { createHash } from "node:crypto";
import {
  createPaperSetupSnapshot,
  type PaperSetupSnapshot,
} from "../../domain/paper-setup-snapshot";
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

export interface PaperSetupExpiryAlertPolicy {
  readonly policyReference: string;
  readonly reminderLeadSeconds: number;
}

export type PaperSetupExpiryAlertKind =
  | "expiry_reminder"
  | "expired";

export interface PaperSetupExpiryAlertEvaluationResult {
  readonly state: BackgroundAlertEvaluationState;
  readonly deliveryIntents: readonly BackgroundAlertTransportIntent[];
  readonly audit: readonly BackgroundAlertEvaluationAuditEnvelope[];
  readonly setupSnapshot: PaperSetupSnapshot;
  readonly lifecycleState:
    | "no_expiry"
    | "before_reminder"
    | "reminder_window"
    | "expired";
}

const maxReferenceLength = 256;
const maxReminderLeadSeconds = 30 * 24 * 60 * 60;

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

function normalizePolicy(
  policy: PaperSetupExpiryAlertPolicy,
): PaperSetupExpiryAlertPolicy {
  if (
    !Number.isSafeInteger(policy.reminderLeadSeconds) ||
    policy.reminderLeadSeconds <= 0 ||
    policy.reminderLeadSeconds > maxReminderLeadSeconds
  ) {
    throw new TypeError("policy.reminderLeadSeconds is invalid.");
  }
  return Object.freeze({
    policyReference: requireOpaqueReference(
      policy.policyReference,
      "policy.policyReference",
    ),
    reminderLeadSeconds: policy.reminderLeadSeconds,
  });
}

function snapshotFingerprint(snapshot: PaperSetupSnapshot): string {
  const sourceIdentity =
    "developmentExpertApplicationId" in snapshot.source
      ? `development:${requireOpaqueReference(
          snapshot.source.developmentExpertApplicationId,
          "setupSnapshot.source.developmentExpertApplicationId",
        )}`
      : `profile:${requireOpaqueReference(
          snapshot.source.expertProfileId,
          "setupSnapshot.source.expertProfileId",
        )}:${requireOpaqueReference(
          snapshot.source.registrationNumber,
          "setupSnapshot.source.registrationNumber",
        )}`;

  return hashParts("nivedge-paper-setup-snapshot-alert-fingerprint-v1", [
    snapshot.snapshotVersion,
    requireOpaqueReference(snapshot.opportunityId, "setupSnapshot.opportunityId"),
    requireOpaqueReference(
      snapshot.opportunityVersionId,
      "setupSnapshot.opportunityVersionId",
    ),
    String(snapshot.opportunityVersionNumber),
    requireOpaqueReference(
      snapshot.instrument.instrumentId,
      "setupSnapshot.instrument.instrumentId",
    ),
    requireOpaqueReference(
      snapshot.instrument.symbol,
      "setupSnapshot.instrument.symbol",
    ),
    snapshot.instrument.market,
    snapshot.direction,
    snapshot.executionMode,
    snapshot.publishedAt ?? "not-published",
    snapshot.validUntil ?? "no-expiry",
    sourceIdentity,
  ]);
}

function alertId(input: {
  readonly accountScopeReference: string;
  readonly opportunityVersionId: string;
  readonly kind: PaperSetupExpiryAlertKind;
}): string {
  return `setup-${input.kind === "expiry_reminder" ? "reminder" : "expired"}:${hashParts(
    "nivedge-paper-setup-expiry-alert-id-v1",
    [
      input.accountScopeReference,
      input.opportunityVersionId,
      input.kind,
    ],
  ).slice(0, 48)}`;
}

function alertDefinitionReference(input: {
  readonly accountScopeReference: string;
  readonly snapshot: PaperSetupSnapshot;
  readonly kind: PaperSetupExpiryAlertKind;
  readonly reminderLeadSeconds: number;
  readonly policyReference: string;
}): string {
  return `nivedge-paper-setup-expiry-definition-v1:${hashParts(
    "nivedge-paper-setup-expiry-definition-v1",
    [
      input.accountScopeReference,
      input.kind,
      snapshotFingerprint(input.snapshot),
      input.snapshot.validUntil ?? "no-expiry",
      input.kind === "expiry_reminder"
        ? `${input.policyReference}:${String(input.reminderLeadSeconds)}`
        : "not-applicable",
    ],
  )}`;
}

function triggerEvidenceReference(input: {
  readonly snapshot: PaperSetupSnapshot;
  readonly kind: PaperSetupExpiryAlertKind;
  readonly evaluatedAt: string;
  readonly reminderLeadSeconds: number;
}): string {
  return `nivedge-paper-setup-expiry-evidence-v1:${hashParts(
    "nivedge-paper-setup-expiry-evidence-v1",
    [
      input.snapshot.opportunityVersionId,
      input.kind,
      input.snapshot.validUntil ?? "no-expiry",
      input.evaluatedAt,
      input.kind === "expiry_reminder"
        ? String(input.reminderLeadSeconds)
        : "not-applicable",
      snapshotFingerprint(input.snapshot),
    ],
  )}`;
}

function episodeReference(input: {
  readonly accountScopeReference: string;
  readonly definitionReference: string;
  readonly firstTriggeredAt: string;
}): string {
  return `nivedge-paper-setup-expiry-episode-v1:${hashParts(
    "nivedge-paper-setup-expiry-episode-v1",
    [
      input.accountScopeReference,
      input.definitionReference,
      input.firstTriggeredAt,
    ],
  )}`;
}

function deliveryIntentReference(episode: string): string {
  return `nivedge-paper-setup-expiry-delivery-intent-v1:${hashParts(
    "nivedge-paper-setup-expiry-delivery-intent-v1",
    [episode],
  )}`;
}

const references: BackgroundDomainAlertReferenceFactory = Object.freeze({
  createEpisodeReference: ({
    accountScopeReference,
    alertDefinitionReference,
    firstTriggeredAt,
  }: {
    readonly accountScopeReference: string;
    readonly alertDefinitionReference: string;
    readonly firstTriggeredAt: string;
  }) =>
    episodeReference({
      accountScopeReference,
      definitionReference: alertDefinitionReference,
      firstTriggeredAt,
    }),
  createDeliveryIntentReference: deliveryIntentReference,
});

function lifecycleState(input: {
  readonly snapshot: PaperSetupSnapshot;
  readonly evaluatedAt: string;
  readonly reminderLeadSeconds: number;
}): PaperSetupExpiryAlertEvaluationResult["lifecycleState"] {
  if (input.snapshot.validUntil === undefined) return "no_expiry";
  const evaluatedAtMs = iso8601TimestampMs(input.evaluatedAt, "evaluatedAt");
  const validUntilMs = iso8601TimestampMs(
    input.snapshot.validUntil,
    "setupSnapshot.validUntil",
  );
  if (evaluatedAtMs >= validUntilMs) return "expired";
  if (
    validUntilMs - evaluatedAtMs <=
    input.reminderLeadSeconds * 1_000
  ) {
    return "reminder_window";
  }
  return "before_reminder";
}

export function evaluatePaperSetupExpiryAlerts(input: {
  readonly accountScopeReference: string;
  readonly cycleReference: string;
  readonly evaluatedAt: string;
  readonly notificationIntent: boolean;
  readonly setupSnapshot: PaperSetupSnapshot;
  readonly state: BackgroundAlertEvaluationState;
  readonly policy: PaperSetupExpiryAlertPolicy;
}): PaperSetupExpiryAlertEvaluationResult {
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
  const policy = normalizePolicy(input.policy);
  const setupSnapshot = createPaperSetupSnapshot(input.setupSnapshot);
  if (
    iso8601TimestampMs(evaluatedAt, "evaluatedAt") <
    iso8601TimestampMs(setupSnapshot.capturedAt, "setupSnapshot.capturedAt")
  ) {
    throw new TypeError(
      "evaluatedAt cannot precede setupSnapshot.capturedAt.",
    );
  }

  let state = validateBackgroundAlertEvaluationState(input.state);
  if (state.accountScopeReference !== accountScopeReference) {
    throw new TypeError(
      "Background alert state is bound to another account scope.",
    );
  }

  const setupLifecycleState = lifecycleState({
    snapshot: setupSnapshot,
    evaluatedAt,
    reminderLeadSeconds: policy.reminderLeadSeconds,
  });
  const audit: BackgroundAlertEvaluationAuditEnvelope[] = [];
  const deliveryIntents: BackgroundAlertTransportIntent[] = [];

  const kinds: readonly PaperSetupExpiryAlertKind[] = [
    "expiry_reminder",
    "expired",
  ];

  for (const kind of kinds) {
    const currentAlertId = alertId({
      accountScopeReference,
      opportunityVersionId: setupSnapshot.opportunityVersionId,
      kind,
    });
    const definitionReference = alertDefinitionReference({
      accountScopeReference,
      snapshot: setupSnapshot,
      kind,
      reminderLeadSeconds: policy.reminderLeadSeconds,
      policyReference: policy.policyReference,
    });

    let condition: BackgroundDomainAlertCondition;
    if (setupLifecycleState === "no_expiry") {
      condition = {
        status: "inactive",
        reason: "setup_valid_until_not_configured",
      };
    } else if (kind === "expiry_reminder") {
      if (setupLifecycleState === "reminder_window") {
        condition = {
          status: "triggered",
          triggeredAt: evaluatedAt,
          triggerEvidenceReference: triggerEvidenceReference({
            snapshot: setupSnapshot,
            kind,
            evaluatedAt,
            reminderLeadSeconds: policy.reminderLeadSeconds,
          }),
          triggerReason: "setup_expiry_reminder_window_entered",
          deliveryReason: "setup_expiry_reminder_transport_intent_ready",
        };
      } else if (setupLifecycleState === "expired") {
        condition = {
          status: "inactive",
          reason: "setup_expired",
        };
      } else {
        condition = {
          status: "waiting",
          reason: "setup_expiry_reminder_not_due",
        };
      }
    } else if (setupLifecycleState === "expired") {
      condition = {
        status: "triggered",
        triggeredAt: evaluatedAt,
        triggerEvidenceReference: triggerEvidenceReference({
          snapshot: setupSnapshot,
          kind,
          evaluatedAt,
          reminderLeadSeconds: policy.reminderLeadSeconds,
        }),
        triggerReason: "setup_validity_expired",
        deliveryReason: "setup_expired_transport_intent_ready",
      };
    } else {
      condition = {
        status: "waiting",
        reason: "setup_still_valid",
      };
    }

    const transition = evaluateBackgroundDomainAlertCondition({
      accountScopeReference,
      cycleReference,
      evaluatedAt,
      notificationIntent: input.notificationIntent,
      policyReference: policy.policyReference,
      alertId: currentAlertId,
      alertDefinitionReference: definitionReference,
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
    setupSnapshot,
    lifecycleState: setupLifecycleState,
  });
}
