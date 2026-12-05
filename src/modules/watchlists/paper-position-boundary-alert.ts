/// <reference types="node" />
import { createHash } from "node:crypto";
import {
  markPaperPosition,
  validatePaperPositionSnapshot,
  type PaperMarkEvidence,
  type PaperPosition,
  type PaperPositionMark,
} from "../../domain/paper-trading";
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

export interface PaperPositionBoundaryAlertPolicy {
  readonly policyReference: string;
  readonly maximumMarkAgeSeconds: number;
}

export type PaperPositionBoundaryAlertKind = "stop_loss" | "target";

export interface PaperPositionBoundaryAlertEvaluationResult {
  readonly state: BackgroundAlertEvaluationState;
  readonly deliveryIntents: readonly BackgroundAlertTransportIntent[];
  readonly audit: readonly BackgroundAlertEvaluationAuditEnvelope[];
  readonly positionMark: PaperPositionMark;
}

const maxReferenceLength = 256;
const maxMarkAgeSecondsLimit = 24 * 60 * 60;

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
  policy: PaperPositionBoundaryAlertPolicy,
): PaperPositionBoundaryAlertPolicy {
  if (
    !Number.isSafeInteger(policy.maximumMarkAgeSeconds) ||
    policy.maximumMarkAgeSeconds < 0 ||
    policy.maximumMarkAgeSeconds > maxMarkAgeSecondsLimit
  ) {
    throw new TypeError("policy.maximumMarkAgeSeconds is invalid.");
  }
  return Object.freeze({
    policyReference: requireOpaqueReference(
      policy.policyReference,
      "policy.policyReference",
    ),
    maximumMarkAgeSeconds: policy.maximumMarkAgeSeconds,
  });
}

function alertId(input: {
  readonly accountScopeReference: string;
  readonly positionId: string;
  readonly kind: PaperPositionBoundaryAlertKind;
}): string {
  return `paper-${input.kind === "stop_loss" ? "stop" : "target"}:${hashParts(
    "nivedge-paper-position-boundary-alert-id-v1",
    [input.accountScopeReference, input.positionId, input.kind],
  ).slice(0, 48)}`;
}

function alertDefinitionReference(input: {
  readonly accountScopeReference: string;
  readonly position: PaperPosition;
  readonly kind: PaperPositionBoundaryAlertKind;
}): string {
  const boundary =
    input.kind === "stop_loss"
      ? input.position.stopLoss
      : input.position.target;
  return `nivedge-paper-position-boundary-definition-v1:${hashParts(
    "nivedge-paper-position-boundary-definition-v1",
    [
      input.accountScopeReference,
      input.position.id,
      input.position.paperFollowRequestId,
      input.position.opportunityVersionId,
      input.position.direction,
      input.position.openedAt,
      input.kind,
      String(boundary),
    ],
  )}`;
}

function triggerEvidenceReference(input: {
  readonly position: PaperPosition;
  readonly mark: PaperPositionMark;
  readonly kind: PaperPositionBoundaryAlertKind;
}): string {
  return `nivedge-paper-position-boundary-evidence-v1:${hashParts(
    "nivedge-paper-position-boundary-evidence-v1",
    [
      input.position.id,
      input.kind,
      input.mark.markedAt,
      String(input.mark.markPrice),
      input.mark.methodologyVersion,
      input.mark.marketDataSourceReference,
    ],
  )}`;
}

function episodeReference(input: {
  readonly accountScopeReference: string;
  readonly definitionReference: string;
  readonly firstTriggeredAt: string;
}): string {
  return `nivedge-paper-position-boundary-episode-v1:${hashParts(
    "nivedge-paper-position-boundary-episode-v1",
    [
      input.accountScopeReference,
      input.definitionReference,
      input.firstTriggeredAt,
    ],
  )}`;
}

function deliveryIntentReference(episode: string): string {
  return `nivedge-paper-position-boundary-delivery-intent-v1:${hashParts(
    "nivedge-paper-position-boundary-delivery-intent-v1",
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

function markAvailability(input: {
  readonly markedAt: string;
  readonly evaluatedAt: string;
  readonly maximumMarkAgeSeconds: number;
}): "fresh" | "future" | "stale" {
  const markedAtMs = iso8601TimestampMs(input.markedAt, "mark.markedAt");
  const evaluatedAtMs = iso8601TimestampMs(
    input.evaluatedAt,
    "evaluatedAt",
  );
  if (markedAtMs > evaluatedAtMs) return "future";
  if (
    evaluatedAtMs - markedAtMs >
    input.maximumMarkAgeSeconds * 1_000
  ) {
    return "stale";
  }
  return "fresh";
}

export function evaluatePaperPositionBoundaryAlerts(input: {
  readonly accountScopeReference: string;
  readonly cycleReference: string;
  readonly evaluatedAt: string;
  readonly notificationIntent: boolean;
  readonly position: PaperPosition;
  readonly markEvidence: PaperMarkEvidence;
  readonly state: BackgroundAlertEvaluationState;
  readonly policy: PaperPositionBoundaryAlertPolicy;
}): PaperPositionBoundaryAlertEvaluationResult {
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
  const position = validatePaperPositionSnapshot(input.position);
  if (position.status !== "open") {
    throw new TypeError(
      "Paper position boundary alerts require an open paper position.",
    );
  }
  const positionMark = markPaperPosition(position, input.markEvidence);
  let state = validateBackgroundAlertEvaluationState(input.state);
  if (state.accountScopeReference !== accountScopeReference) {
    throw new TypeError(
      "Background alert state is bound to another account scope.",
    );
  }

  const availability = markAvailability({
    markedAt: positionMark.markedAt,
    evaluatedAt,
    maximumMarkAgeSeconds: policy.maximumMarkAgeSeconds,
  });
  const audit: BackgroundAlertEvaluationAuditEnvelope[] = [];
  const deliveryIntents: BackgroundAlertTransportIntent[] = [];

  const definitions: readonly {
    readonly kind: PaperPositionBoundaryAlertKind;
    readonly configured: boolean;
  }[] = [
    { kind: "stop_loss", configured: true },
    { kind: "target", configured: position.target !== null },
  ];

  for (const definition of definitions) {
    const currentAlertId = alertId({
      accountScopeReference,
      positionId: position.id,
      kind: definition.kind,
    });
    const definitionReference = alertDefinitionReference({
      accountScopeReference,
      position,
      kind: definition.kind,
    });
    const existing = state.episodes.find(
      (item) => item.alertId === currentAlertId,
    );
    if (
      existing !== undefined &&
      existing.alertDefinitionReference !== definitionReference
    ) {
      throw new TypeError(
        "Existing paper boundary episode does not match the current position definition.",
      );
    }
    if (
      existing !== undefined &&
      iso8601TimestampMs(existing.lastEvaluatedAt, "episode.lastEvaluatedAt") >
        iso8601TimestampMs(evaluatedAt, "evaluatedAt")
    ) {
      throw new TypeError(
        "evaluatedAt cannot precede existing paper boundary episode chronology.",
      );
    }

    let condition: BackgroundDomainAlertCondition;
    if (!definition.configured) {
      condition = {
        status: "inactive",
        reason: "paper_target_not_configured",
      };
    } else if (availability !== "fresh") {
      condition = {
        status: "unavailable",
        reason:
          availability === "future"
            ? "paper_mark_from_future"
            : "paper_mark_stale",
      };
    } else if (positionMark.exitTrigger === definition.kind) {
      condition = {
        status: "triggered",
        triggeredAt: positionMark.markedAt,
        triggerEvidenceReference: triggerEvidenceReference({
          position,
          mark: positionMark,
          kind: definition.kind,
        }),
        triggerReason: `paper_${definition.kind}_reached`,
        deliveryReason: `paper_${definition.kind}_transport_intent_ready`,
      };
    } else {
      condition = {
        status: "waiting",
        reason: "paper_boundary_waiting",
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
    positionMark,
  });
}
