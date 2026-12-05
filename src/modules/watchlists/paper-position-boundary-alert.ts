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
  createBackgroundAlertEvaluationAuditEnvelope,
  validateBackgroundAlertEvaluationState,
  type BackgroundAlertEvaluationAuditEnvelope,
  type BackgroundAlertEvaluationState,
  type BackgroundAlertTriggerEpisode,
} from "./background-alert-evaluation";
import {
  validateBackgroundAlertTransportIntent,
  type BackgroundAlertTransportIntent,
} from "./background-alert-transport-intent";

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

function createTransportIntent(input: {
  readonly accountScopeReference: string;
  readonly alertId: string;
  readonly episode: BackgroundAlertTriggerEpisode;
  readonly evaluatedAt: string;
}): BackgroundAlertTransportIntent {
  if (input.episode.triggerEvidenceReference === undefined) {
    throw new TypeError(
      "Paper boundary episode requires retained trigger evidence.",
    );
  }
  return validateBackgroundAlertTransportIntent({
    deliveryIntentReference:
      input.episode.deliveryIntentReference ??
      deliveryIntentReference(input.episode.episodeReference),
    episodeReference: input.episode.episodeReference,
    accountScopeReference: input.accountScopeReference,
    alertId: input.alertId,
    observedAt: input.episode.firstTriggeredAt,
    evaluatedAt: input.evaluatedAt,
    sourceReference: input.episode.triggerEvidenceReference,
  });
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
  const state = validateBackgroundAlertEvaluationState(input.state);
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

  const episodes = new Map(
    state.episodes.map((item) => [item.alertId, item] as const),
  );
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
    const existing = episodes.get(currentAlertId);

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

    if (!definition.configured) {
      if (existing !== undefined) {
        episodes.delete(currentAlertId);
        audit.push(
          createBackgroundAlertEvaluationAuditEnvelope({
            cycleReference,
            eventType: "alert_rearmed",
            occurredAt: evaluatedAt,
            accountScopeReference,
            policyReference: policy.policyReference,
            alertId: currentAlertId,
            alertDefinitionReference: definitionReference,
            episodeReference: existing.episodeReference,
            decisionReason: "paper_target_not_configured",
          }),
        );
      }
      continue;
    }

    if (availability !== "fresh") {
      audit.push(
        createBackgroundAlertEvaluationAuditEnvelope({
          cycleReference,
          eventType: "alert_unavailable",
          occurredAt: evaluatedAt,
          accountScopeReference,
          policyReference: policy.policyReference,
          alertId: currentAlertId,
          alertDefinitionReference: definitionReference,
          ...(existing === undefined
            ? {}
            : { episodeReference: existing.episodeReference }),
          decisionReason:
            availability === "future"
              ? "paper_mark_from_future"
              : "paper_mark_stale",
        }),
      );
      continue;
    }

    const triggered = positionMark.exitTrigger === definition.kind;
    if (!triggered) {
      if (existing !== undefined) {
        episodes.delete(currentAlertId);
        audit.push(
          createBackgroundAlertEvaluationAuditEnvelope({
            cycleReference,
            eventType: "alert_rearmed",
            occurredAt: evaluatedAt,
            accountScopeReference,
            policyReference: policy.policyReference,
            alertId: currentAlertId,
            alertDefinitionReference: definitionReference,
            episodeReference: existing.episodeReference,
            decisionReason: "paper_boundary_waiting",
          }),
        );
      } else {
        audit.push(
          createBackgroundAlertEvaluationAuditEnvelope({
            cycleReference,
            eventType: "alert_waiting",
            occurredAt: evaluatedAt,
            accountScopeReference,
            policyReference: policy.policyReference,
            alertId: currentAlertId,
            alertDefinitionReference: definitionReference,
            decisionReason: "paper_boundary_waiting",
          }),
        );
      }
      continue;
    }

    let episode = existing;
    if (episode === undefined) {
      const evidenceReference = triggerEvidenceReference({
        position,
        mark: positionMark,
        kind: definition.kind,
      });
      const newEpisodeReference = episodeReference({
        accountScopeReference,
        definitionReference,
        firstTriggeredAt: positionMark.markedAt,
      });
      const newDeliveryIntentReference =
        deliveryIntentReference(newEpisodeReference);
      episode = Object.freeze({
        alertId: currentAlertId,
        alertDefinitionReference: definitionReference,
        episodeReference: newEpisodeReference,
        firstTriggeredAt: positionMark.markedAt,
        lastEvaluatedAt: evaluatedAt,
        deliveryState: input.notificationIntent
          ? ("planned" as const)
          : ("deferred_intent" as const),
        triggerEvidenceReference: evidenceReference,
        ...(input.notificationIntent
          ? {
              deliveryIntentReference: newDeliveryIntentReference,
              plannedAt: evaluatedAt,
            }
          : {}),
      });
      episodes.set(currentAlertId, episode);
      audit.push(
        createBackgroundAlertEvaluationAuditEnvelope({
          cycleReference,
          eventType: "alert_trigger_started",
          occurredAt: evaluatedAt,
          accountScopeReference,
          policyReference: policy.policyReference,
          alertId: currentAlertId,
          alertDefinitionReference: definitionReference,
          episodeReference: newEpisodeReference,
          observationReference: evidenceReference,
          decisionReason: `paper_${definition.kind}_reached`,
        }),
      );
    } else {
      episode = Object.freeze({
        ...episode,
        lastEvaluatedAt: evaluatedAt,
      });
      episodes.set(currentAlertId, episode);
    }

    if (episode.deliveryState === "planned") {
      if (existing !== undefined) {
        audit.push(
          createBackgroundAlertEvaluationAuditEnvelope({
            cycleReference,
            eventType: "alert_trigger_deduplicated",
            occurredAt: evaluatedAt,
            accountScopeReference,
            policyReference: policy.policyReference,
            alertId: currentAlertId,
            alertDefinitionReference: definitionReference,
            episodeReference: episode.episodeReference,
            deliveryIntentReference: episode.deliveryIntentReference,
            observationReference: episode.triggerEvidenceReference,
            decisionReason: "delivery_already_planned_for_episode",
          }),
        );
        continue;
      }
    } else if (!input.notificationIntent) {
      audit.push(
        createBackgroundAlertEvaluationAuditEnvelope({
          cycleReference,
          eventType: "alert_delivery_deferred_intent",
          occurredAt: evaluatedAt,
          accountScopeReference,
          policyReference: policy.policyReference,
          alertId: currentAlertId,
          alertDefinitionReference: definitionReference,
          episodeReference: episode.episodeReference,
          observationReference: episode.triggerEvidenceReference,
          decisionReason: "account_notification_intent_off",
        }),
      );
      continue;
    } else {
      const intentReference = deliveryIntentReference(
        episode.episodeReference,
      );
      episode = Object.freeze({
        ...episode,
        lastEvaluatedAt: evaluatedAt,
        deliveryState: "planned" as const,
        deliveryIntentReference: intentReference,
        plannedAt: evaluatedAt,
      });
      episodes.set(currentAlertId, episode);
    }

    const intent = createTransportIntent({
      accountScopeReference,
      alertId: currentAlertId,
      episode,
      evaluatedAt,
    });
    deliveryIntents.push(intent);
    audit.push(
      createBackgroundAlertEvaluationAuditEnvelope({
        cycleReference,
        eventType: "alert_delivery_planned",
        occurredAt: evaluatedAt,
        accountScopeReference,
        policyReference: policy.policyReference,
        alertId: currentAlertId,
        alertDefinitionReference: definitionReference,
        episodeReference: episode.episodeReference,
        deliveryIntentReference: intent.deliveryIntentReference,
        observationReference: episode.triggerEvidenceReference,
        decisionReason: `paper_${definition.kind}_transport_intent_ready`,
      }),
    );
  }

  const nextState = validateBackgroundAlertEvaluationState({
    version: 1,
    accountScopeReference,
    episodes: [...episodes.values()].sort((left, right) =>
      left.alertId.localeCompare(right.alertId),
    ),
  });

  return Object.freeze({
    state: nextState,
    deliveryIntents: Object.freeze(deliveryIntents),
    audit: Object.freeze(audit),
    positionMark,
  });
}
